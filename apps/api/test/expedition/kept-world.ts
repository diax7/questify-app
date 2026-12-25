import { readFile, writeFile } from "node:fs/promises";
import { startMediaFixture, type MediaFixture } from "#test/storage/media-test-store";
import { reopenTestDatabase, type TestDatabase } from "#test/support/test-db";

/**
 * A demo world that outlives its server. `EXPEDITION_KEEP=<file>` names the file that remembers it: the next start goes
 * on with the same events, people and sign-ins, and runs the migrations that came since. Without the file, or when a
 * migration it ran was edited afterwards, a new world is made.
 */
export type SeededEvent = Readonly<{ orgId: string; eventId: string }>;
export type World = Readonly<{ db: TestDatabase; media: MediaFixture; event: SeededEvent }>;
type Note = Readonly<{ main: string; media: string; event: SeededEvent }>;

export async function keptWorld(file: string, origin: string): Promise<World | undefined> {
  const text = await readFile(file, "utf8").catch(() => undefined);
  if (text === undefined) return undefined;
  const note = JSON.parse(text) as Note;
  try {
    const db = await reopenTestDatabase(note.main);
    return { db, media: await startMediaFixture(origin, note.media), event: note.event };
  } catch (error) {
    process.stderr.write(`The kept world cannot go on, so a new one is made: ${String(error)}\n`);
    return undefined;
  }
}

export async function noteWorld(file: string, { db, media, event }: World): Promise<void> {
  const main = new URL(db.appUrl).pathname.slice(1);
  await writeFile(file, `${JSON.stringify({ main, media: media.media.name, event })}\n`);
}
