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
const FILE = "0274_copied_bonus.sql";

/** Migration 0274 on an event that was copied before it: the bonus it brought gets its places, and no other bonus changes. */
describe.skipIf(TEST_DATABASE_URL === undefined)(
  "the places of a copied bonus (0274) on live data",
  () => {
    let db: TestDatabase;
    let event = "";

    const owner = async <T extends QueryResultRow>(text: string, values: unknown[] = []) =>
      (await db.owner.query<T>(text, values)).rows;
    /** A quest with a bonus of so many places, of which only `rows` were ever made. */
    const bonus = async (slots: number, rows: number): Promise<string> => {
      const quest = randomUUID();
      await owner(
        `INSERT INTO quest (id, event_id, category_id, type, title_en, points, repeat_cap, type_config)
         SELECT $1, $2, c.id, 'scan_qr', 'Gate', 10, 1, '{}' FROM category c WHERE c.event_id = $2 LIMIT 1`,
        [quest, event],
      );
      await owner(
        `INSERT INTO quest_first_bonus (quest_id, organizer_id, event_id, points, slots)
         SELECT id, organizer_id, event_id, 5, $2 FROM quest WHERE id = $1`,
        [quest, slots],
      );
      await owner(
        `INSERT INTO quest_bonus_slot (quest_id, place, organizer_id, event_id)
         SELECT q.id, g, q.organizer_id, q.event_id FROM quest q, generate_series(1, $2::integer) g WHERE q.id = $1`,
        [quest, rows],
      );
      return quest;
    };
    const free = async (quest: string) =>
      (
        await owner<{ place: number }>(
          "SELECT place FROM quest_bonus_slot WHERE quest_id = $1 AND completion_id IS NULL ORDER BY place",
          [quest],
        )
      ).map(({ place }) => place);

    beforeAll(async () => {
      const directory = await mkdtemp(join(tmpdir(), "questify-pre-copied-bonus-"));
      try {
        for (const file of await readdir(migrations)) {
          if (file < "0274") await cp(join(migrations, file), join(directory, file));
        }
        db = await createTestDatabase(directory);
      } finally {
        await rm(directory, { recursive: true, force: true });
      }
      event = (await seedTwoTenants(db.owner)).eventA;
      await owner("INSERT INTO category (event_id, name_en) VALUES ($1, 'All')", [event]);
    });
    afterAll(async () => {
      await db?.close();
    });

    it("gives the bonus without places all of them, and leaves one that has its own alone", async () => {
      const copied = await bonus(3, 0);
      const own = await bonus(2, 2);
      await db.owner.query("BEGIN");
      await db.owner.query(await readFile(join(migrations, FILE), "utf8"));
      await db.owner.query("COMMIT");
      expect([await free(copied), await free(own)]).toEqual([
        [1, 2, 3],
        [1, 2],
      ]);
    });
  },
);
