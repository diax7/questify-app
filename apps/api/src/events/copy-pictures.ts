import { setTimeout as wait } from "node:timers/promises";
import type { Pool, PoolClient } from "pg";
import { withConnection } from "#src/db/connection";
import { withRequestContext } from "#src/db/context";
import { readEvent, type EventRecord } from "#src/events/store";
import type { EventLog } from "#src/events/templates";
import { teamSeat, type OrganizerContext } from "#src/organizers/store";
import type { ObjectStore } from "#src/storage/client";
import { copyKeyOf, copyKeysOf } from "#src/storage/small";

/** The dashboard waits 15 seconds for a duplicate; its pictures may take this much of them. */
export const COPY_PICTURES_MS = 6000;
/** The media pool has four connections: the players' photos keep the other two. */
const AT_ONCE = 2;

export type CopyPicturesDeps = Readonly<{
  pool: Pool;
  storage?: ObjectStore | undefined;
  log: EventLog;
  /** How long the bytes may take (COPY_PICTURES_MS); a test shortens it. */
  copyPicturesMs?: number;
}>;

/** One picture to copy: the bytes at `source_key` go to `target_key`, whose row `image` waits for them. */
type Slot = Readonly<{ image: string; source_key: string; target_key: string }>;

/** The smaller copies go along where the source has them; a picture without one is a picture all the same. */
async function copySmaller(storage: ObjectStore, from: string, to: string): Promise<void> {
  for (const [size, source] of copyKeysOf(from)) {
    const target = copyKeyOf(to, size);
    if (target === undefined) continue;
    try {
      const blob = await storage.get(source);
      if (blob !== undefined) await storage.put(target, blob.body);
    } catch {
      // The doors then give the picture itself.
    }
  }
}

/** Copies the bytes, two pictures at a time, and answers the rows whose bytes arrived in time. A failure skips a picture. */
async function copyBytes(
  storage: ObjectStore,
  slots: readonly Slot[],
  milliseconds: number,
): Promise<string[]> {
  const waiting = [...slots];
  const written: string[] = [];
  const over = new AbortController();
  const lane = async (): Promise<void> => {
    for (let slot = waiting.shift(); slot !== undefined; slot = waiting.shift()) {
      const { image, source_key: from, target_key: to } = slot;
      const blob = await storage.get(from).catch(() => undefined);
      if (over.signal.aborted) return;
      if (blob === undefined) continue;
      await copySmaller(storage, from, to);
      if (over.signal.aborted) return;
      await storage.put(to, blob.body).then(
        () => written.push(image),
        () => undefined,
      );
      if (over.signal.aborted) return;
    }
  };
  await Promise.race([
    Promise.all(Array.from({ length: AT_ONCE }, lane)),
    wait(milliseconds, undefined, { signal: over.signal }).catch(() => undefined),
  ]);
  over.abort();
  return [...written];
}

/** The database's SQLSTATE, else the kind of error: never its text. */
const codeOf = (error: unknown): string => {
  const code = (error as { code?: unknown } | null)?.code;
  if (typeof code === "string") return code;
  return error instanceof Error ? error.name : "unknown";
};

/**
 * Gives a copied event the logo, the banner and the prize pictures of its source (docs/plans/2026-12-24-player-server.md
 * section 8), after the copy itself is committed: the bytes live in another database. The rows are reserved first and a
 * picture is named only once its bytes are written, so whatever stops this leaves the event without that picture and the
 * daily clean-up takes the rest. Answers the event as it is now, and never throws: the event is made either way.
 */
export async function copyPictures(
  deps: CopyPicturesDeps,
  team: OrganizerContext,
  sourceId: string,
  made: EventRecord,
): Promise<EventRecord> {
  if (deps.storage === undefined) return made;
  const about = { event: "event.copy_pictures", source: sourceId, target: made.id };
  const asTeam = <T>(work: (client: PoolClient) => Promise<T>): Promise<T> =>
    withConnection(deps.pool, (client) =>
      withRequestContext(client, teamSeat(team), () => work(client)),
    );
  try {
    const { rows: slots } = await asTeam((client) =>
      client.query<Slot>("SELECT * FROM event_copy_pictures($1, $2)", [sourceId, made.id]),
    );
    const written = await copyBytes(deps.storage, slots, deps.copyPicturesMs ?? COPY_PICTURES_MS);
    if (written.length < slots.length) {
      deps.log("warn", { ...about, pictures: slots.length, written: written.length });
    }
    if (written.length === 0) return made;
    return await asTeam(async (client) => {
      await client.query("SELECT event_copy_pictures_done($1, $2, $3)", [
        sourceId,
        made.id,
        written,
      ]);
      return (await readEvent(client, team.organizerId, made.id)) ?? made;
    });
  } catch (error) {
    deps.log("warn", { ...about, code: codeOf(error) });
    return made;
  }
}
