import { randomBytes, randomUUID } from "node:crypto";
import { cp, mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client, type QueryResultRow } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withRequestContext } from "#src/db/context";
import {
  TEST_DATABASE_URL,
  connectAsOwner,
  createTestDatabase,
  seedTwoTenants,
  type TestDatabase,
} from "#test/support/test-db";

const migrations = join(import.meta.dirname, "../../migrations");
const FILE = "0213_characters_and_tiers.sql";
/** Where the levels start (0044): the XP one scan pays decides which level a player lands on. */
const XP = { eight: 4399, nine: 4400, fifteen: 11_900, sixteen: 13_500 };
const TITLES = ["level-9", "level-15", "level-21"];
const CHARACTERS = ["character-sand-cat", "character-oryx", "character-horse"];

const refusal = (work: Promise<unknown>) =>
  work.then(
    () => "none",
    (error: { code?: string; message?: string }) => `${error.code} ${error.message}`,
  );

type Owned = { item_id: string; source: string; source_level: number | null; earned_at: Date };

/**
 * Migration 0213 on a database with players in it (ADR-845 point 7): a level's title becomes a character, and nobody
 * loses what they own or wear. Level 21 was given another reward by an admin before anyone reached it.
 */
describe.skipIf(TEST_DATABASE_URL === undefined)("characters and tiers (0213) on live data", () => {
  let db: TestDatabase;
  let migration: Client;
  let ids: Awaited<ReturnType<typeof seedTwoTenants>>;
  let quest = "";
  let players: { sixteen: string; nine: string; below: string; gone: string; racing: string };
  let before: { items: Owned[]; worn: unknown[]; xp: unknown[]; reached: unknown[] };
  let waitedOn: string[] = [];

  const owner = async <T extends QueryResultRow>(sql: string, values: unknown[] = []) =>
    (await db.owner.query<T>(sql, values)).rows;
  const as = async <T extends QueryResultRow>(
    player: string,
    sql: string,
    values: unknown[] = [],
  ) =>
    (await withRequestContext(db.app, { playerId: player }, () => db.app.query<T>(sql, values)))
      .rows;
  const newPlayer = async (name: string) => {
    const [row] = await owner<{ id: string }>(
      "INSERT INTO player (username) VALUES ($1) RETURNING id",
      [name],
    );
    const id = row?.id ?? "";
    await owner("INSERT INTO enrollment (organizer_id, event_id, player_id) VALUES ($1, $2, $3)", [
      ids.orgA,
      ids.eventA,
      id,
    ]);
    return id;
  };
  const scanPays = (xp: number) =>
    owner(
      "UPDATE platform_setting SET value = jsonb_build_object('questXp', $1::int) WHERE key = 'xp'",
      [xp],
    );
  const SCAN = "SELECT * FROM complete_quest($1, 'code', NULL, 'ABC', $2, NULL)";
  /** A new player whose one scan pays this much XP, so they cross every level up to it. */
  const playerAt = async (name: string, xp: number) => {
    const id = await newPlayer(name);
    await scanPays(xp);
    const [row] = await as<{ completion_id: string }>(id, SCAN, [quest, randomUUID()]);
    return { id, completion: row?.completion_id ?? "" };
  };
  const owned = (player: string, items: readonly string[]) =>
    owner<Owned>(
      `SELECT item_id, source, source_level, earned_at FROM player_item
       WHERE player_id = $1 AND item_id = ANY ($2) ORDER BY item_id`,
      [player, items],
    );
  const snapshot = async () => ({
    items: await owner<Owned>(
      `SELECT player_id, item_id, source, source_level, earned_at, seen_at FROM player_item
       WHERE item_id <> ALL ($1) ORDER BY player_id, item_id`,
      [[...TITLES, ...CHARACTERS]],
    ),
    worn: await owner("SELECT * FROM player_equipment ORDER BY player_id"),
    xp: await owner("SELECT player_id, xp, level FROM player_xp ORDER BY player_id"),
    reached: await owner("SELECT * FROM level_reached ORDER BY player_id, level"),
  });
  /** Deletes the account as the player does: the items go, the levels reached stay. */
  const erase = async (player: string) => {
    const hash = randomBytes(32);
    await owner(
      `INSERT INTO player_deletion_challenge
         (id, token_hash, player_id, contact_key, code_hash, expires_at, deletion_hash, deletion_expires_at)
       VALUES ($1, $2, $3, $4, $5, now() + interval '1 hour', $6, now() + interval '1 hour')`,
      [randomUUID(), randomBytes(32), player, randomBytes(32), randomBytes(32), hash],
    );
    const [done] = await as<{ outcome: string }>(
      player,
      "SELECT outcome FROM erase_player($1, true, $2)",
      [hash, randomUUID()],
    );
    expect(done).toEqual({ outcome: "erased" });
  };

  /** Runs the file while a scan that crosses level 9 is still open, and says which table the file waited for. */
  const migrateDuringAScan = async (player: string) => {
    await scanPays(XP.nine);
    await db.app.query("BEGIN");
    await db.app.query("SELECT set_config('app.player_id', $1, true)", [player]);
    await db.app.query(SCAN, [quest, randomUUID()]);
    const { rows } = await migration.query<{ pid: number }>("SELECT pg_backend_pid() AS pid");
    await migration.query("BEGIN");
    const running = migration.query(await readFile(join(migrations, FILE), "utf8"));
    for (let attempt = 0; attempt < 300 && waitedOn.length === 0; attempt += 1) {
      const waits = await owner<{ name: string }>(
        "SELECT relation::regclass::text AS name FROM pg_locks WHERE pid = $1 AND NOT granted AND relation IS NOT NULL",
        [rows[0]?.pid],
      );
      waitedOn = waits.map((row) => row.name);
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    await db.app.query("COMMIT");
    before = await snapshot();
    await running;
    await migration.query("COMMIT");
  };

  beforeAll(async () => {
    const directory = await mkdtemp(join(tmpdir(), "questify-pre-characters-"));
    try {
      for (const file of await readdir(migrations)) {
        if (file < "0213") await cp(join(migrations, file), join(directory, file));
      }
      db = await createTestDatabase(directory);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
    migration = await connectAsOwner(db);
    ids = await seedTwoTenants(db.owner);
    const [category] = await owner<{ id: string }>(
      "INSERT INTO category (event_id, name_en) VALUES ($1, 'Characters') RETURNING id",
      [ids.eventA],
    );
    const [made] = await owner<{ id: string }>(
      `INSERT INTO quest (event_id, category_id, type, title_en, points, type_config)
       VALUES ($1, $2, 'enter_code', 'Levels', 10, '{"code":"ABC"}') RETURNING id`,
      [ids.eventA, category?.id],
    );
    quest = made?.id ?? "";
    await owner(
      "INSERT INTO item (id, kind, name_ar, name_en) VALUES ('guide-title', 'title', 'دليل', 'Guide')",
    );
    await owner("UPDATE level_item SET item_id = 'guide-title' WHERE level = 21");
    players = {
      sixteen: (await playerAt("levels_sixteen", XP.sixteen)).id,
      nine: (await playerAt("levels_nine", XP.nine)).id,
      below: (await playerAt("levels_below", XP.eight)).id,
      gone: (await playerAt("levels_gone", XP.fifteen)).id,
      racing: await newPlayer("levels_racing"),
    };
    await as(players.nine, `SELECT equip_player('{"titleId": "level-9"}')`);
    await as(players.nine, "SELECT see_owned_items($1)", [["level-9"]]);
    await as(players.sixteen, `SELECT equip_player('{"titleId": "level-15"}')`);
    await erase(players.gone);
    await migrateDuringAScan(players.racing);
  });
  afterAll(async () => {
    await migration?.end();
    await db?.close();
  });

  it("waits for a scan in flight at player_xp, and gives that player the character too", async () => {
    expect(waitedOn).toEqual(["player_xp"]);
    expect(await owned(players.racing, [...TITLES, ...CHARACTERS])).toMatchObject([
      { item_id: "character-sand-cat", source: "level", source_level: 9 },
      { item_id: "level-9", source: "questify", source_level: null },
    ]);
  });

  it("keeps every title already won, with its day, and adds the character of each level reached", async () => {
    const reached = await owner<{ level: number; reached_at: Date }>(
      "SELECT level, reached_at FROM level_reached WHERE player_id = $1 AND level IN (9, 15) ORDER BY level",
      [players.sixteen],
    );
    const [ninth, fifteenth] = reached.map((row) => row.reached_at);
    expect(await owned(players.sixteen, [...TITLES, ...CHARACTERS])).toEqual([
      { item_id: "character-oryx", source: "level", source_level: 15, earned_at: fifteenth },
      { item_id: "character-sand-cat", source: "level", source_level: 9, earned_at: ninth },
      { item_id: "level-15", source: "questify", source_level: null, earned_at: fifteenth },
      { item_id: "level-9", source: "questify", source_level: null, earned_at: ninth },
    ]);
    expect((await owned(players.nine, CHARACTERS)).map((row) => row.item_id)).toEqual([
      "character-sand-cat",
    ]);
  });

  it("gives nothing below level 9 and nothing to a deleted account", async () => {
    expect(await owned(players.below, [...TITLES, ...CHARACTERS])).toEqual([]);
    expect(
      await owner("SELECT item_id FROM player_item WHERE player_id = $1", [players.gone]),
    ).toEqual([]);
  });

  it("changes nothing else: other items, what is worn, XP and the levels reached", async () => {
    expect(await snapshot()).toEqual(before);
    const [worn] = await as<{ equipment: { title: unknown } }>(
      players.nine,
      "SELECT equipment FROM own_equipment()",
    );
    expect(worn?.equipment.title).toMatchObject({ id: "level-9" });
    const [title] = await owner<{ seen: boolean }>(
      "SELECT seen_at IS NOT NULL AS seen FROM player_item WHERE player_id = $1 AND item_id = 'level-9'",
      [players.nine],
    );
    expect(title).toEqual({ seen: true });
  });

  it("leaves a level alone whose reward an admin changed; its character waits in the catalog", async () => {
    expect(
      await owner(
        "SELECT level, item_id FROM level_item WHERE level IN (9, 15, 21) ORDER BY level",
      ),
    ).toEqual([
      { level: 9, item_id: "character-sand-cat" },
      { level: 15, item_id: "character-oryx" },
      { level: 21, item_id: "guide-title" },
    ]);
    expect(await owner("SELECT visual_key FROM item WHERE id = 'character-horse'")).toEqual([
      { visual_key: "horse" },
    ]);
  });

  it("gives a new player the character, not the title, in the answer of the scan that reached the level", async () => {
    const fresh = await playerAt("levels_fresh", XP.nine);
    expect((await owned(fresh.id, [...TITLES, ...CHARACTERS])).map((row) => row.item_id)).toEqual([
      "character-sand-cat",
    ]);
    const [row] = await as<{ items: { id: string }[] }>(
      fresh.id,
      "SELECT own_level_items($1) AS items",
      [fresh.completion],
    );
    expect(row?.items.at(-1)).toEqual({
      id: "character-sand-cat",
      kind: "character",
      name: { ar: "قط الرمال", en: "Sand cat" },
      visualKey: "sand-cat",
    });
    await as(fresh.id, `SELECT equip_player('{"characterId": "character-sand-cat"}')`);
  });

  it("gives everything once: a second fill adds nothing", async () => {
    const count = () => owner("SELECT count(*)::int AS n FROM player_item");
    const first = await count();
    await owner("SELECT backfill_level_items()");
    expect(await count()).toEqual(first);
  });

  it("switches the guard of owned items back on, for the owner's own hand too", async () => {
    expect(
      await owner(
        "SELECT tgenabled FROM pg_trigger WHERE tgname = 'owned_item_guard' AND tgrelid = 'player_item'::regclass",
      ),
    ).toEqual([{ tgenabled: "A" }]);
    expect(
      await refusal(
        owner(
          "UPDATE player_item SET source = 'questify', source_level = NULL WHERE player_id = $1 AND item_id = 'character-sand-cat'",
          [players.nine],
        ),
      ),
    ).toMatch(/^42501 earned items/);
  });

  it.each([
    ["a character with an unknown picture", "art-1", "character", "lion", false],
    ["a character with no picture", "art-2", "character", null, false],
    ["a character with a frame", "art-3", "character", "frame-01", false],
    ["a title with a picture", "art-4", "title", "oryx", false],
    ["a frame with a character", "art-5", "frame", "horse", false],
    ["an organizer's souvenir with an animal", "souvenir-1", "character", "horse", false],
    ["an organizer's souvenir with the chest", "souvenir-2", "character", "chest", true],
    ["a character of Questify's own", "art-6", "character", "oryx", true],
    ["the last frame", "art-7", "frame", "frame-20", true],
  ])("the picture rule: %s", async (_name, id, kind, visual, allowed) => {
    const outcome = await refusal(
      owner(
        "INSERT INTO item (id, kind, name_ar, name_en, visual_key) VALUES ($1, $2, 'اسم', 'Name', $3)",
        [id, kind, visual],
      ),
    );
    if (allowed) expect(outcome).toBe("none");
    else expect(outcome).toMatch(/^23514 /);
  });
});
