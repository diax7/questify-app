import { randomUUID } from "node:crypto";
import { cp, mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { QueryResultRow } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withRequestContext } from "#src/db/context";
import {
  TEST_DATABASE_URL,
  createTestDatabase,
  seedTwoTenants,
  type TestDatabase,
} from "#test/support/test-db";

const migrations = join(import.meta.dirname, "../../migrations");
const FILE = "0230_emerald_frame.sql";
/** Where level 16 starts (0044): one scan that pays this much crosses every level up to it. */
const SIXTEEN = 13_500;
const FRAME = { id: "level-16", kind: "frame", visualKey: "frame-07" };

/** Migration 0230 on a database where a player already wears the frame: it only changes how the frame is called. */
describe.skipIf(TEST_DATABASE_URL === undefined)("the emerald frame (0230) on live data", () => {
  let db: TestDatabase;
  let sql = "";
  let player = "";

  const owner = async <T extends QueryResultRow>(text: string, values: unknown[] = []) =>
    (await db.owner.query<T>(text, values)).rows;
  const as = async <T extends QueryResultRow>(text: string, values: unknown[] = []) =>
    (await withRequestContext(db.app, { playerId: player }, () => db.app.query<T>(text, values)))
      .rows;
  const worn = async () => {
    const [row] = await as<{ equipment: { frame: unknown } }>(
      "SELECT equipment FROM own_equipment()",
    );
    return row?.equipment.frame;
  };
  const rest = async () => ({
    items: await owner("SELECT * FROM item WHERE id <> 'level-16' ORDER BY id"),
    given: await owner("SELECT * FROM level_item ORDER BY level"),
    owned: await owner("SELECT * FROM player_item ORDER BY player_id, item_id"),
    equipped: await owner("SELECT * FROM player_equipment ORDER BY player_id"),
  });
  /** Runs the file inside a transaction that is taken back, so each test starts from the same names. */
  const tried = async (before: string, look: () => Promise<void>) => {
    await db.owner.query("BEGIN");
    try {
      await db.owner.query(before);
      await db.owner.query(sql);
      await look();
    } finally {
      await db.owner.query("ROLLBACK");
    }
  };

  beforeAll(async () => {
    const directory = await mkdtemp(join(tmpdir(), "questify-pre-emerald-"));
    try {
      for (const file of await readdir(migrations)) {
        if (file < "0230") await cp(join(migrations, file), join(directory, file));
      }
      db = await createTestDatabase(directory);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
    sql = await readFile(join(migrations, FILE), "utf8");
    const ids = await seedTwoTenants(db.owner);
    player = ids.playerA;
    const [category] = await owner<{ id: string }>(
      "INSERT INTO category (event_id, name_en) VALUES ($1, 'Frames') RETURNING id",
      [ids.eventA],
    );
    const [quest] = await owner<{ id: string }>(
      `INSERT INTO quest (event_id, category_id, type, title_en, points, type_config)
       VALUES ($1, $2, 'enter_code', 'Frames', 10, '{"code":"ABC"}') RETURNING id`,
      [ids.eventA, category?.id],
    );
    await owner(
      "UPDATE platform_setting SET value = jsonb_build_object('questXp', $1::int) WHERE key = 'xp'",
      [SIXTEEN],
    );
    await as("SELECT * FROM complete_quest($1, 'code', NULL, 'ABC', $2, NULL)", [
      quest?.id,
      randomUUID(),
    ]);
    await as(`SELECT equip_player('{"frameId": "level-16"}')`);
  });
  afterAll(async () => {
    await db?.close();
  });

  it.each([
    ["the English name", "UPDATE item SET name_en = 'Jewel frame' WHERE id = 'level-16'"],
    ["the Arabic name", "UPDATE item SET name_ar = 'إطار الدانة' WHERE id = 'level-16'"],
  ])("leaves a frame alone when an admin changed %s", async (_name, renamed) => {
    await tried(renamed, async () => {
      const [frame] = await owner<{ name_ar: string; name_en: string }>(
        "SELECT name_ar, name_en FROM item WHERE id = 'level-16'",
      );
      expect([frame?.name_ar, frame?.name_en]).not.toContain("إطار الزمرد");
      expect([frame?.name_ar, frame?.name_en]).not.toContain("Emerald frame");
    });
  });

  it("gives the frame its new name for whoever wears it, and changes nothing else", async () => {
    expect(await worn()).toMatchObject({
      ...FRAME,
      name: { ar: "إطار الجوهرة", en: "Gem frame" },
    });
    const before = await rest();
    await db.owner.query("BEGIN");
    await db.owner.query(sql);
    await db.owner.query("COMMIT");
    expect(await worn()).toMatchObject({
      ...FRAME,
      name: { ar: "إطار الزمرد", en: "Emerald frame" },
    });
    expect(await rest()).toEqual(before);
  });
});
