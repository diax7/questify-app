import { readFile, writeFile } from "node:fs/promises";
import { startMediaFixture, type MediaFixture } from "#test/storage/media-test-store";
import { keepTestDatabases, reopenTestDatabase, type TestDatabase } from "#test/support/test-db";

/**
 * A demo world that outlives its server. `EXPEDITION_KEEP=<file>` names the file that remembers it: the next start goes
 * on with the same events, people and sign-ins, and runs the migrations that came since. Without the file, or when a
 * migration it ran was edited afterwards, a new world is made. No sweep of old test databases takes a world that is
 * remembered, also while its server is off; one that a new world replaces goes with the next sweep. A note that is lost
 * leaves its two databases marked: drop them by hand (their comment is `kept`).
 */
export type SeededEvent = Readonly<{ orgId: string; eventId: string }>;
export type World = Readonly<{ db: TestDatabase; media: MediaFixture; event: SeededEvent }>;
type Note = Readonly<{ main: string; media: string; event: SeededEvent }>;

export async function keptWorld(file: string, origin: string): Promise<World | undefined> {
  const text = await readFile(file, "utf8").catch(() => undefined);
  if (text === undefined) return undefined;
  const note = JSON.parse(text) as Note;
  const names = [note.main, note.media];
  try {
    const db = await reopenTestDatabase(note.main);
    const media = await startMediaFixture(origin, note.media);
    await keepTestDatabases(names, true);
    return { db, media, event: note.event };
  } catch (error) {
    process.stderr.write(`The kept world cannot go on, so a new one is made: ${String(error)}\n`);
    await keepTestDatabases(names, false);
    return undefined;
  }
}

export async function noteWorld(file: string, { db, media, event }: World): Promise<void> {
  const main = new URL(db.appUrl).pathname.slice(1);
  const { name } = media.media;
  await keepTestDatabases([main, name], true);
  await writeFile(file, `${JSON.stringify({ main, media: name, event })}\n`);
}
