import { randomUUID } from "node:crypto";
import { cp, mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { QueryResultRow } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  TEST_DATABASE_URL,
  createTestDatabase,
  seedTwoTenants,
  type TestDatabase,
} from "#test/support/test-db";

const migrations = join(import.meta.dirname, "../../migrations");
const FILE = "0266_event_together.sql";

/** Migration 0266 on events whose results were confirmed before it: each gets its number, and nobody hears of it. */
describe.skipIf(TEST_DATABASE_URL === undefined)(
  "the event's common number (0266) on live data",
  () => {
    let db: TestDatabase;
    let ids: Awaited<ReturnType<typeof seedTwoTenants>>;

    const owner = async <T extends QueryResultRow>(text: string, values: unknown[] = []) =>
      (await db.owner.query<T>(text, values)).rows;
    const idOf = async (text: string, values: unknown[]) =>
      (await owner<{ id: string }>(text, values))[0]?.id ?? "";
    const done = (event: string, enrollment: string, quest: string, occurrence: number) =>
      owner(
        `INSERT INTO quest_completion (organizer_id, event_id, enrollment_id, quest_id, occurrence, method,
                                     idempotency_key)
       SELECT organizer_id, event_id, id, $3, $4, 'qr', $5 FROM enrollment WHERE event_id = $1 AND id = $2`,
        [event, enrollment, quest, occurrence, randomUUID()],
      );
    /** An event that is over, with one quest done twice by one player, its results confirmed or also revealed. */
    const settled = async (code: string, revealed: boolean) => {
      const event = await idOf(
        `INSERT INTO event (organizer_id, join_code, name_en, status, starts_at, ends_at)
       VALUES ($1, $2, 'Over', 'ended', now() - interval '2 days', now() - interval '1 day') RETURNING id`,
        [ids.orgA, code],
      );
      const category = await idOf(
        "INSERT INTO category (event_id, name_en) VALUES ($1, 'All') RETURNING id",
        [event],
      );
      const quest = await idOf(
        `INSERT INTO quest (event_id, category_id, type, title_en, points, repeat_cap, type_config)
       VALUES ($1, $2, 'scan_qr', 'Gate', 10, 5, '{}') RETURNING id`,
        [event, category],
      );
      const enrollment = await idOf(
        "INSERT INTO enrollment (organizer_id, event_id, player_id) VALUES ($1, $2, $3) RETURNING id",
        [ids.orgA, event, ids.playerB],
      );
      await done(event, enrollment, quest, 1);
      await done(event, enrollment, quest, 2);
      await owner(
        `INSERT INTO event_result (event_id, organizer_id, revealed_at)
       VALUES ($1, $2, CASE WHEN $3 THEN now() END)`,
        [event, ids.orgA, revealed],
      );
      return event;
    };

    beforeAll(async () => {
      const directory = await mkdtemp(join(tmpdir(), "questify-pre-together-"));
      try {
        for (const file of await readdir(migrations)) {
          if (file < "0266") await cp(join(migrations, file), join(directory, file));
        }
        db = await createTestDatabase(directory);
      } finally {
        await rm(directory, { recursive: true, force: true });
      }
      ids = await seedTwoTenants(db.owner);
    });
    afterAll(async () => {
      await db?.close();
    });

    it("counts every event with results once, and moves nothing else", async () => {
      const [open, told] = [await settled("OVER1", false), await settled("OVER2", true)];
      const rest = () =>
        owner(
          `SELECT event_id, confirmed_at, revealed_at, claim_until, (SELECT count(*) FROM notice) AS notices
         FROM event_result ORDER BY event_id`,
        );
      const before = await rest();
      await db.owner.query("BEGIN");
      await db.owner.query(await readFile(join(migrations, FILE), "utf8"));
      await db.owner.query("COMMIT");
      expect(await rest()).toEqual(before);
      const numbers = await owner<{ event_id: string; quests_done: number }>(
        "SELECT event_id, quests_done FROM event_result",
      );
      expect(new Map(numbers.map((row) => [row.event_id, row.quests_done]))).toEqual(
        new Map([
          [open, 1],
          [told, 1],
        ]),
      );
    });
  },
);
