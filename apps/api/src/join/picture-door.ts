import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { Pool } from "pg";
import { notFound, tooManyAttempts } from "#src/auth/http-errors";
import { addressBucket } from "#src/auth/normalize";
import { withConnection } from "#src/db/connection";
import { withRequestContext } from "#src/db/context";
import { createPictureLimits, type PictureLimits } from "#src/join/picture-limits";
import type { ObjectStore } from "#src/storage/client";
import {
  countRead,
  createReadGate,
  gatedRead,
  sendBlob,
  type ReadGate,
} from "#src/storage/media-route";
import { keyInSize, readPicture, sizeOf } from "#src/storage/small";

/** Pictures at a time and waiting: a gate of its own, so a crowd at this door never closes the players' photos. */
export const PICTURE_ACTIVE = 3;
export const PICTURE_WAITING = 512;
/** How long this server remembers which stored image a code and a picture lead to, and how many at most. */
export const KEY_MEMORY = { ms: 30_000, max: 2_000 } as const;
/** A page may keep a picture for five minutes, as long as today's links live. */
const PICTURE_CACHE = "public, max-age=300";

const CODE = /^[A-Za-z0-9]{4,12}$/;
const KIND =
  /^(?:(banner|logo)|(sponsor|prize)-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}))$/;
const LOGO = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Which picture of which event a path asks for; `target` is the sponsor's or the reward's id, never an image's. */
type Asked = Readonly<{ code: string; kind: string; what: string; target: string | null }>;

/** What `public_event_picture` answers (0211): `known` and `listed` are never told to the caller. */
type Found = Readonly<{ known: boolean; listed: boolean; key: string | null }>;

export type PictureDoorDeps = Readonly<{
  pool: Pool;
  storage?: ObjectStore | undefined;
  gate?: ReadGate;
  limits?: PictureLimits;
  now?: () => number;
}>;

/** The path's code and picture, or undefined for anything that can name none: no database read follows. */
function askedOf(params: unknown): Asked | undefined {
  const { joinCode, kind } = params as Readonly<{ joinCode: string; kind: string }>;
  const parts = KIND.exec(kind);
  if (!CODE.test(joinCode) || parts === null) {
    return undefined;
  }
  return { code: joinCode, kind, what: parts[1] ?? parts[2] ?? "", target: parts[3] ?? null };
}

const nameOf = ({ code, kind }: Asked): string => `${code.toLowerCase()} ${kind}`;

/** The pictures found lately, by code and kind: hits only, so a wrong code is always looked up and counted. */
function createKeyMemory(now: () => number) {
  const found = new Map<string, Readonly<{ listed: boolean; key: string; until: number }>>();
  return {
    get: (asked: Asked) => {
      const entry = found.get(nameOf(asked));
      return entry !== undefined && entry.until > now() ? entry : undefined;
    },
    keep: (asked: Asked, listed: boolean, key: string): void => {
      if (found.size >= KEY_MEMORY.max) {
        found.clear();
      }
      found.set(nameOf(asked), { listed, key, until: now() + KEY_MEMORY.ms });
    },
  };
}

/** The anonymous seat's one read: the event by its code, and the key of the picture asked for. */
async function lookUp(pool: Pool, asked: Asked, listedOnly: boolean): Promise<Found> {
  return withConnection(pool, (client) =>
    withRequestContext(client, {}, async () => {
      const { rows } = await client.query<Found>(
        "SELECT known, listed, key FROM public_event_picture($1, $2, $3, $4)",
        [asked.code, asked.what, asked.target, listedOnly],
      );
      return rows[0] ?? { known: false, listed: false, key: null };
    }),
  );
}

type Door = Readonly<{
  pool: Pool;
  limits: PictureLimits;
  memory: ReturnType<typeof createKeyMemory>;
}>;

/**
 * The key of the picture for this address, `undefined` for none, or the seconds an address that used up its wrong codes
 * must wait. Such an address still gets the events of the public list, whose codes are no secret, and the codes it opened
 * before; any other code gets the wait, right or wrong, after the same read, so it learns nothing about a code.
 */
async function keyFor(
  door: Door,
  address: string,
  asked: Asked,
): Promise<string | number | undefined> {
  const { limits, memory } = door;
  const wait = limits.heldBack(address, asked.code);
  const kept = memory.get(asked);
  if (kept !== undefined && (wait === undefined || kept.listed)) {
    limits.opened(address, asked.code);
    return kept.key;
  }
  const found = await lookUp(door.pool, asked, wait !== undefined);
  if (!found.known) {
    if (wait === undefined) {
      limits.missed(address);
    }
    return wait;
  }
  limits.opened(address, asked.code);
  if (found.key === null) {
    return undefined;
  }
  memory.keep(asked, found.listed, found.key);
  return found.key;
}

/** The key of a logo on a stamp another player sees, by the id the stamp names; undefined for every other id. */
async function stampLogoKey(pool: Pool, logoId: string): Promise<string | undefined> {
  return withConnection(pool, (client) =>
    withRequestContext(client, {}, async () => {
      const { rows } = await client.query<{ key: string | null }>(
        "SELECT public_stamp_logo_key($1) AS key",
        [logoId],
      );
      return rows[0]?.key ?? undefined;
    }),
  );
}

function tooMany(reply: FastifyReply, seconds: number): never {
  countRead("refused");
  reply.header("retry-after", String(seconds));
  throw tooManyAttempts({ retryAfterSeconds: seconds });
}

function noPicture(): never {
  countRead("refused");
  throw notFound();
}

/** Finds a picture for an address: its key, `undefined` for none, or the seconds the address must wait. */
type Find = (address: string) => Promise<string | number | undefined>;

/**
 * The public pictures: the bytes themselves, never a link, under one gate and one count for each address. With
 * `?size=small` those of the small copy, or of the picture where none was made. Every refusal is the same 404.
 *
 * - `GET /v1/public/events/{joinCode}/images/{kind}` (ADR-854 point 6), `kind` = `banner`, `logo`, `sponsor-{id}` or
 *   `prize-{rewardId}`: the pictures the public card names and nothing else. It takes no image id. A wrong code, a draft,
 *   an archived or suspended event, a private event's prize and an id of another event are refused.
 * - `GET /v1/public/logos/{logoId}`: the logo on a stamp another player sees, by the id the stamp names, since a stamp
 *   says neither the event's code nor its id. It opens while the public card of that ended public event opens and the
 *   picture is still its logo; every other id is refused.
 */
export function registerPublicPictureRoute(app: FastifyInstance, deps: PictureDoorDeps): void {
  const gate = deps.gate ?? createReadGate(PICTURE_ACTIVE, PICTURE_WAITING);
  const now = deps.now ?? Date.now;
  const limits = deps.limits ?? createPictureLimits(now);
  const door: Door = { pool: deps.pool, limits, memory: createKeyMemory(now) };
  /** `findOf` reads the path alone: undefined for one that can name no picture, and no database read follows. */
  const serve =
    (findOf: (params: unknown) => Find | undefined) =>
    async (request: FastifyRequest, reply: FastifyReply) => {
      reply.header("cache-control", "no-store");
      const address = addressBucket(request.ip);
      const full = limits.take(address);
      if (full !== undefined) {
        return tooMany(reply, full);
      }
      const find = findOf(request.params);
      const size = sizeOf(request.query);
      const storage = deps.storage;
      if (find === undefined || size === null || storage === undefined) {
        return noPicture();
      }
      const found = await gatedRead(gate, reply, async () => {
        const key = await find(address);
        return typeof key === "string" ? readPicture(storage, keyInSize(key, size)) : key;
      });
      if (typeof found === "number") {
        return tooMany(reply, found);
      }
      return found === undefined ? noPicture() : sendBlob(reply, request, found, PICTURE_CACHE);
    };
  const anybody = { config: { access: "public" } } as const;
  const eventPicture = (params: unknown): Find | undefined => {
    const asked = askedOf(params);
    return asked && ((address) => keyFor(door, address, asked));
  };
  const stampLogo = (params: unknown): Find | undefined => {
    const { logoId } = params as Readonly<{ logoId: string }>;
    return LOGO.test(logoId) ? () => stampLogoKey(deps.pool, logoId) : undefined;
  };
  app.get("/v1/public/events/:joinCode/images/:kind", anybody, serve(eventPicture));
  app.get("/v1/public/logos/:logoId", anybody, serve(stampLogo));
}
