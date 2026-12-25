import Fastify, { type FastifyInstance } from "fastify";
import type { Pool } from "pg";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { registerConventions } from "#src/conventions";
import { MemoryIdempotencyStore } from "#src/idempotency-store";
import { KEY_MEMORY, registerPublicPictureRoute } from "#src/join/picture-door";
import { PICTURE_LIMITS, createPictureLimits } from "#src/join/picture-limits";
import { StorageError, type ObjectStore, type StoredBlob } from "#src/storage/client";
import { createReadGate, registerMediaRoutes } from "#src/storage/media-route";
import { createMediaStore } from "#src/storage/media-store";
import { fakePool } from "#test/support/fake-pool";
import { recordTelemetry, type Recording } from "#test/support/telemetry";

const ID = "33333333-3333-4333-8333-333333333333";
const NOW = PICTURE_LIMITS.wrongCodesWindowMs * 3000;
const blobOf = (key: string): StoredBlob => ({
  contentType: key.endsWith(".png") ? "image/png" : "image/jpeg",
  bytes: key.length,
  sha256: Buffer.alloc(32, key.length),
  body: Buffer.from(key),
});

type Answer = Readonly<{ known: boolean; listed: boolean; key: string | null }>;
const NOTHING: Answer = { known: false, listed: false, key: null };

/** The events of the fake database: on the public list or not, and the key of each picture. */
const EVENTS: Readonly<
  Record<string, Readonly<{ listed: boolean; keys: Record<string, string> }>>
> = {
  open1: { listed: true, keys: { banner: "open/banner.jpg", logo: "open/logo.png" } },
  quiet1: {
    listed: false,
    keys: {
      banner: "quiet/banner.jpg",
      [`prize ${ID}`]: "quiet/prize.jpg",
      [`sponsor ${ID}`]: "quiet/sponsor.png",
    },
  },
};

/** The logos that stand on a stamp another player sees, by the id the stamp names. */
const STAMP_LOGO = "44444444-4444-4444-8444-444444444444";
const STAMP_LOGOS: Readonly<Record<string, string>> = { [STAMP_LOGO]: "ended/logo.png" };

type Options = Readonly<{
  get?: ObjectStore["get"];
  /** The keys of the open event's pictures, in place of the ones above. */
  keys?: Record<string, string>;
  storage?: "none";
  gate?: ReturnType<typeof createReadGate>;
}>;

let app: FastifyInstance | undefined;
afterEach(async () => {
  await app?.close();
  app = undefined;
});

/** Both doors over a fake database that answers as its two functions do; `asked` keeps each read's values. */
async function doorWith(options: Options = {}) {
  const asked: (readonly unknown[])[] = [];
  const clock = { now: NOW };
  const { pool } = fakePool((sql, values) => {
    asked.push(values);
    if (sql === "SELECT public_stamp_logo_key($1) AS key") {
      return { rows: [{ key: STAMP_LOGOS[String(values[0])] ?? null }] };
    }
    expect(sql).toBe("SELECT known, listed, key FROM public_event_picture($1, $2, $3, $4)");
    const [code, what, target, listedOnly] = values as [string, string, string | null, boolean];
    const named = EVENTS[code.toLowerCase()];
    const event = named?.listed ? { ...named, keys: options.keys ?? named.keys } : named;
    const hidden = event === undefined || (listedOnly && !event.listed);
    const kind = target === null ? what : `${what} ${target}`;
    return {
      rows: [
        hidden ? NOTHING : { known: true, listed: event.listed, key: event.keys[kind] ?? null },
      ],
    };
  });
  const store = createMediaStore({} as Pool, {
    origin: "https://api.example.test",
    secret: "r".repeat(32),
    now: () => clock.now,
  });
  const storage: ObjectStore = { ...store, get: options.get ?? (async (key) => blobOf(key)) };
  const now = () => clock.now;
  const limits = createPictureLimits(now);
  app = Fastify({ trustProxy: true });
  registerConventions(app, {
    idempotencyStore: new MemoryIdempotencyStore(),
    minAppVersion: "1.0.0",
  });
  registerMediaRoutes(app, { storage, now });
  registerPublicPictureRoute(app, {
    pool,
    limits,
    now,
    ...(options.storage === "none" ? {} : { storage }),
    ...(options.gate === undefined ? {} : { gate: options.gate }),
  });
  await app.ready();
  const server = app;
  const under =
    (base: string) =>
    (path: string, ip = "198.51.100.7", headers: Record<string, string> = {}) =>
      server.inject({
        method: "GET",
        url: `/v1/public/${base}/${path}`,
        headers: { "x-forwarded-for": ip, ...headers },
      });
  return { get: under("events"), logo: under("logos"), asked, clock, limits, server, storage };
}

const outcomeOf = (reply: { statusCode: number; json: <T>() => T }) => [
  reply.statusCode,
  reply.json<{ code: string }>().code,
];

/** The one public picture door (ADR-854 point 6): what it serves, its one 404, its limits and its own gate. */
describe("the public picture door", () => {
  it("sends the banner, the logo, a sponsor's logo and a prize's picture as nothing but pictures", async () => {
    const { get, asked } = await doorWith();
    const banner = await get("OPEN1/images/banner");
    expect(banner.statusCode).toBe(200);
    expect(banner.rawPayload.toString()).toBe("open/banner.jpg");
    expect(banner.headers).toMatchObject({
      "content-type": "image/jpeg",
      "cache-control": "public, max-age=300",
      "content-disposition": "inline",
      "content-security-policy": expect.stringMatching(/^default-src 'none'/),
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
      "cross-origin-resource-policy": "cross-origin",
      "accept-ranges": "none",
    });
    expect((await get("open1/images/logo")).headers["content-type"]).toBe("image/png");
    expect((await get(`QUIET1/images/sponsor-${ID}`)).body).toBe("quiet/sponsor.png");
    expect((await get(`QUIET1/images/prize-${ID}`)).body).toBe("quiet/prize.jpg");
    expect(asked).toEqual([
      ["OPEN1", "banner", null, false],
      ["open1", "logo", null, false],
      ["QUIET1", "sponsor", ID, false],
      ["QUIET1", "prize", ID, false],
    ]);
  });

  it("answers 304 to its own ETag and HEAD without a body", async () => {
    const { get, server } = await doorWith();
    const etag = String((await get("OPEN1/images/banner")).headers["etag"]);
    const again = await get("OPEN1/images/banner", "198.51.100.7", { "if-none-match": etag });
    expect([again.statusCode, again.body]).toEqual([304, ""]);
    const head = await server.inject({
      method: "HEAD",
      url: "/v1/public/events/OPEN1/images/banner",
    });
    expect([head.statusCode, head.body, head.headers["content-type"]]).toEqual([
      200,
      "",
      "image/jpeg",
    ]);
  });

  it("answers one and the same 404 for every refusal, and asks nothing for a path that names no picture", async () => {
    const { get, asked } = await doorWith({
      get: async (key) => (key.startsWith("open/logo") ? undefined : blobOf(key)),
    });
    const paths = [
      "OPEN1/images/icon",
      "OPEN1/images/BANNER",
      "OPEN1/images/banner.jpg",
      "OPEN1/images/prize",
      "OPEN1/images/prize-1",
      `OPEN1/images/prize-${ID.toUpperCase().replace("3", "A")}`,
      `OPEN1/images/logo-${ID}`,
      "abc/images/banner",
      "TOOLONGACODE1/images/banner",
      "OPEN%201/images/banner",
    ];
    const bodies = new Set<string>();
    for (const path of paths) {
      const refused = await get(path);
      expect([path, ...outcomeOf(refused)]).toEqual([path, 404, "not_found"]);
      expect(refused.headers["cache-control"]).toBe("no-store");
      bodies.add(refused.body.replace(/"requestId":"[^"]*"/, ""));
    }
    expect(asked).toEqual([]);
    // a wrong code, a picture the event does not have, and a key whose bytes are gone
    for (const path of ["NOPE99/images/banner", `OPEN1/images/prize-${ID}`, "OPEN1/images/logo"]) {
      const refused = await get(path);
      expect([path, ...outcomeOf(refused)]).toEqual([path, 404, "not_found"]);
      bodies.add(refused.body.replace(/"requestId":"[^"]*"/, ""));
    }
    expect(asked).toHaveLength(3);
    expect(bodies.size).toBe(1);
  });

  it("gives the small copy for ?size=small, the picture where none was made, and a 404 for any other size", async () => {
    const at = (kind: string) => `o/a/e/b/${kind}/${ID}.jpg`;
    const held = new Set([at("banner"), at("bannersmall"), at("picture"), "open/logo.png"]);
    const { get, asked } = await doorWith({
      get: async (key) => (held.has(key) ? blobOf(key) : undefined),
      keys: { banner: at("banner"), logo: "open/logo.png", [`prize ${ID}`]: at("picture") },
    });
    const bytes = async (path: string) => {
      const reply = await get(`OPEN1/images/${path}`);
      return reply.statusCode === 200 ? reply.body : outcomeOf(reply);
    };
    expect(await bytes("banner?size=small")).toBe(at("bannersmall"));
    expect(await bytes("banner")).toBe(at("banner"));
    expect(await bytes(`prize-${ID}?size=small`)).toBe(at("picture"));
    expect(await bytes("logo?size=small")).toBe("open/logo.png");
    // The banner's medium copy was never made here, and a prize's picture has none: both are given whole.
    expect(await bytes("banner?size=medium")).toBe(at("banner"));
    expect(await bytes(`prize-${ID}?size=medium`)).toBe(at("picture"));
    held.add(at("bannermedium"));
    expect(await bytes("banner?size=medium")).toBe(at("bannermedium"));
    // One look-up a picture, whatever its size; a size that is not on the list asks nothing at all.
    expect(asked).toHaveLength(3);
    for (const size of ["400", "SMALL", "", "large", "small&size=small"]) {
      expect([size, await bytes(`logo?size=${size}`)]).toEqual([size, [404, "not_found"]]);
    }
    expect(asked).toHaveLength(3);
  });

  it("asks nothing and answers the 404 on a server without a media store", async () => {
    const { get, asked } = await doorWith({ storage: "none" });
    expect(outcomeOf(await get("OPEN1/images/banner"))).toEqual([404, "not_found"]);
    expect(asked).toEqual([]);
  });

  it("remembers for 30 seconds where a picture is, and never that a code is wrong", async () => {
    const { get, asked, clock } = await doorWith();
    await get("OPEN1/images/banner");
    expect((await get("open1/images/banner", "203.0.113.9")).statusCode).toBe(200);
    expect(asked).toHaveLength(1);
    clock.now += KEY_MEMORY.ms;
    await get("OPEN1/images/banner");
    expect(asked).toHaveLength(2);
    await get("NOPE99/images/banner");
    await get("NOPE99/images/banner");
    expect(asked).toHaveLength(4);
  });

  it("holds an address back after 60 wrong codes: public events and codes it opened stay, any other code is 429", async () => {
    const { get, asked } = await doorWith();
    const guesser = "203.0.113.50";
    expect((await get("QUIET1/images/banner", guesser)).statusCode).toBe(200);
    for (let i = 0; i < PICTURE_LIMITS.wrongCodes; i += 1) {
      expect((await get(`NOPE${i}/images/banner`, guesser)).statusCode).toBe(404);
    }
    const late = await get("NOPE99/images/banner", guesser);
    expect(outcomeOf(late)).toEqual([429, "too_many_attempts"]);
    expect(late.headers["retry-after"]).toBe("600");
    expect(late.headers["cache-control"]).toBe("no-store");
    expect(asked.at(-1)).toEqual(["NOPE99", "banner", null, true]);
    // the public list's event, first from the database and then from memory, and the code opened before
    expect((await get("OPEN1/images/banner", guesser)).statusCode).toBe(200);
    expect((await get("OPEN1/images/banner", guesser)).statusCode).toBe(200);
    expect((await get("OPEN1/images/logo", guesser)).statusCode).toBe(200);
    expect((await get("QUIET1/images/banner", guesser)).statusCode).toBe(200);
    // one neighbour's guesses hold nobody else back
    expect((await get("QUIET1/images/banner", "203.0.113.51")).statusCode).toBe(200);
  });

  it("tells a guesser nothing about a code it never opened, not even one other people are looking at now", async () => {
    const { get, asked } = await doorWith();
    const guesser = "203.0.113.60";
    expect((await get("QUIET1/images/banner")).statusCode).toBe(200);
    for (let i = 0; i < PICTURE_LIMITS.wrongCodes; i += 1) {
      await get(`NOPE${i}/images/banner`, guesser);
    }
    const before = asked.length;
    const right = await get("QUIET1/images/banner", guesser);
    const wrong = await get("NOPE99/images/banner", guesser);
    expect(outcomeOf(right)).toEqual(outcomeOf(wrong));
    expect(right.headers["retry-after"]).toBe(wrong.headers["retry-after"]);
    // both after one read of the same kind
    expect(asked.slice(before)).toEqual([
      ["QUIET1", "banner", null, true],
      ["NOPE99", "banner", null, true],
    ]);
  });

  it("counts wrong codes one by one, also when they come all at once", async () => {
    const { get, asked } = await doorWith();
    const burst = await Promise.all(
      Array.from({ length: 200 }, (_, i) => get(`NOPE${i}/images/banner`, "203.0.113.70")),
    );
    const refused = burst.filter((reply) => reply.statusCode === 429).length;
    // at most the door's three places pass the count at the same moment
    expect(200 - refused).toBeGreaterThanOrEqual(PICTURE_LIMITS.wrongCodes);
    expect(200 - refused).toBeLessThanOrEqual(PICTURE_LIMITS.wrongCodes + 2);
    expect(asked).toHaveLength(200);
  });

  it("answers 429 past the address limit, before the path is read", async () => {
    const { get, asked, limits } = await doorWith();
    for (let i = 0; i < PICTURE_LIMITS.perMinute; i += 1) {
      limits.take("198.51.100.7");
    }
    const over = await get("OPEN1/images/banner");
    expect(outcomeOf(over)).toEqual([429, "too_many_attempts"]);
    expect(over.headers["retry-after"]).toBe("60");
    expect(outcomeOf(await get("OPEN1/images/nothing"))).toEqual([429, "too_many_attempts"]);
    expect(asked).toEqual([]);
    expect((await get("OPEN1/images/banner", "203.0.113.80")).statusCode).toBe(200);
  });

  it("answers 503 when it is full, gives the place back, and never closes the signed photos", async () => {
    const waiting: (() => void)[] = [];
    const slow = async (key: string) => {
      if (key.startsWith("open/")) {
        await new Promise<void>((resolve) => waiting.push(resolve));
      }
      return blobOf(key);
    };
    const { get, server, storage } = await doorWith({ get: slow, gate: createReadGate(1, 1) });
    const first = get("OPEN1/images/banner");
    const second = get("OPEN1/images/banner");
    await expect.poll(() => waiting.length).toBe(1);
    const full = await get("OPEN1/images/banner");
    expect(outcomeOf(full)).toEqual([503, "media_busy"]);
    expect(full.headers["retry-after"]).toBe("1");
    const photo = `o/${ID}/e/${ID}/submission/${ID}.jpg`;
    const link = new URL(storage.signGet(photo, 300).url);
    const signed = await server.inject({ method: "GET", url: `${link.pathname}${link.search}` });
    expect(signed.statusCode).toBe(200);
    waiting.shift()?.();
    await expect.poll(() => waiting.length).toBe(1);
    waiting.shift()?.();
    expect([(await first).statusCode, (await second).statusCode]).toEqual([200, 200]);
    const next = get("OPEN1/images/banner");
    await expect.poll(() => waiting.length).toBe(1);
    waiting.shift()?.();
    expect((await next).statusCode).toBe(200);
  });

  it("answers 503 when the media database fails, and gives the place back", async () => {
    let down = true;
    const { get } = await doorWith({
      gate: createReadGate(1, 0),
      get: async (key) => {
        if (down) {
          throw new StorageError("get", "timeout");
        }
        return blobOf(key);
      },
    });
    const failed = await get("OPEN1/images/banner");
    expect(outcomeOf(failed)).toEqual([503, "media_busy"]);
    expect(failed.headers["cache-control"]).toBe("no-store");
    down = false;
    expect((await get("OPEN1/images/banner")).statusCode).toBe(200);
  });
});

/** An answer without the one thing two refusals never share. */
const bodyOf = (reply: { body: string }) => reply.body.replace(/"requestId":"[^"]*"/, "");

/** The logo on a stamp another player sees (0253), by the id the stamp names, through the same door. */
describe("the public logo of a stamp", () => {
  it("sends the picture alone, with the card's headers, its ETag and HEAD", async () => {
    const { get, logo, asked, server } = await doorWith();
    const card = await get("OPEN1/images/logo");
    const seen = await logo(STAMP_LOGO);
    expect([seen.statusCode, seen.body]).toEqual([200, "ended/logo.png"]);
    const names = [
      "content-type",
      "cache-control",
      "content-disposition",
      "content-security-policy",
    ];
    const more = ["x-content-type-options", "referrer-policy", "cross-origin-resource-policy"];
    for (const name of [...names, ...more]) {
      expect([name, seen.headers[name]]).toEqual([name, card.headers[name]]);
    }
    expect(asked.at(-1)).toEqual([STAMP_LOGO]);
    const again = await logo(STAMP_LOGO, "198.51.100.7", {
      "if-none-match": String(seen.headers["etag"]),
    });
    expect([again.statusCode, again.body]).toEqual([304, ""]);
    const head = await server.inject({ method: "HEAD", url: `/v1/public/logos/${STAMP_LOGO}` });
    expect([head.statusCode, head.body]).toEqual([200, ""]);
  });

  it("answers the pictures' one 404 for every other id, and asks nothing for a path that is no id", async () => {
    const { get, logo, asked } = await doorWith();
    const card = await get("OPEN1/images/icon");
    const shapes = ["1", "open1", `${STAMP_LOGO}.png`, `x${STAMP_LOGO}`, ID.replace("3", "G")];
    for (const path of [...shapes, `${STAMP_LOGO}?size=large`]) {
      const refused = await logo(path);
      expect([path, ...outcomeOf(refused)]).toEqual([path, 404, "not_found"]);
      expect(bodyOf(refused)).toBe(bodyOf(card));
    }
    expect(asked).toEqual([]);
    const unknown = await logo(ID);
    expect(outcomeOf(unknown)).toEqual([404, "not_found"]);
    expect(unknown.headers["cache-control"]).toBe("no-store");
    expect(bodyOf(unknown)).toBe(bodyOf(card));
    expect(asked).toEqual([[ID]]);
  });

  it("answers the 404 for a logo whose bytes are gone, and asks nothing without a media store", async () => {
    const gone = await doorWith({ get: async () => undefined });
    expect(outcomeOf(await gone.logo(STAMP_LOGO))).toEqual([404, "not_found"]);
    await gone.server.close();
    const off = await doorWith({ storage: "none" });
    expect(outcomeOf(await off.logo(STAMP_LOGO))).toEqual([404, "not_found"]);
    expect(off.asked).toEqual([]);
  });

  it("counts with the event's pictures: an address that used up its minute gets neither", async () => {
    const { get, logo, asked, limits } = await doorWith();
    for (let i = 1; i < PICTURE_LIMITS.perMinute; i += 1) {
      limits.take("198.51.100.7");
    }
    expect((await logo(STAMP_LOGO)).statusCode).toBe(200);
    for (const over of [await logo(STAMP_LOGO), await get("OPEN1/images/banner")]) {
      expect(outcomeOf(over)).toEqual([429, "too_many_attempts"]);
    }
    expect(asked).toEqual([[STAMP_LOGO]]);
    expect((await logo(STAMP_LOGO, "203.0.113.80")).statusCode).toBe(200);
  });
});

describe("the public picture door's count", () => {
  let recording: Recording;
  beforeEach(() => {
    recording = recordTelemetry();
  });
  afterEach(async () => {
    await recording.shutdown();
  });

  it("joins the media reads, by how each ended", async () => {
    const { get } = await doorWith();
    const etag = String((await get("OPEN1/images/banner")).headers["etag"]);
    await get("OPEN1/images/banner", "198.51.100.7", { "if-none-match": etag });
    await get("OPEN1/images/icon");
    await get("NOPE99/images/banner");
    const points = (await recording.metrics()).get("questify.media.reads") ?? [];
    expect(
      Object.fromEntries(
        points.map((point) => [point.attributes["questify.outcome"], point.value]),
      ),
    ).toEqual({ ok: 1, not_modified: 1, refused: 2 });
  });
});
