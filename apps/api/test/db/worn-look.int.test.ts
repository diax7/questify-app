import { randomBytes, randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Pool, type PoolClient } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { withRequestContext, type RequestContext } from "#src/db/context";
import {
  createStaff,
  signInFully,
  startApp,
  withSession,
  type TestApp,
} from "#test/support/auth-app";
import { seedFullPlayer, type FullPlayer } from "#test/support/full-player";
import {
  addMember,
  createTestDatabase,
  TEST_DATABASE_URL,
  type TestDatabase,
} from "#test/support/test-db";

type Row = Record<string, unknown>;
type Face = Readonly<{ avatar: unknown; frame?: unknown }>;
/** Every id a read below names. */
type World = Readonly<{
  me: string;
  other: string;
  event: string;
  /** A second event of the organizer: the wearer asks to join it, and works at it. */
  nextEvent: string;
  /** What the event holds, by name: a quest, a flag, a ticket, a session, an item, `me` in it, a code of `other`, two devices. */
  thing: (name: string) => string;
  team: RequestContext;
  operator: RequestContext;
  admin: RequestContext;
}>;
type Read = Readonly<{
  name: string;
  as: (world: World) => RequestContext;
  sql: string;
  values?: (world: World) => unknown[];
  /** Only the app reads it, and draws no frame there. */
  app?: true;
}>;

const team = (world: World) => world.team;
const operator = (world: World) => world.operator;
const admin = (world: World) => world.admin;
const inEvent = (world: World) => [world.event];
const request = () => randomUUID();

/** Every read that shows a player to somebody else, but for the rankings and a profile (they send `equipment`). */
const READS: readonly Read[] = [
  {
    name: "the big screen's ranking",
    as: (world) => ({ deviceId: world.thing("screen") }),
    sql: "SELECT screen_ranking() AS answer",
  },
  {
    name: "the winners on the big screen",
    as: (world) => ({ deviceId: world.thing("screen") }),
    sql: "SELECT screen_finale() AS answer",
  },
  {
    name: "the kiosk's greeting",
    as: (world) => ({ deviceId: world.thing("kiosk") }),
    sql: "SELECT * FROM kiosk_scan_subject($1)",
    values: (world) => [world.me],
  },
  {
    name: "the organizer's results",
    as: team,
    sql: "SELECT * FROM results_places($1)",
    values: inEvent,
  },
  {
    name: "the players' results",
    as: (world) => ({ playerId: world.other }),
    sql: "SELECT * FROM event_results($1)",
    values: inEvent,
  },
  {
    name: "the organizer's players",
    as: team,
    sql: "SELECT * FROM event_players($1, NULL, 50, NULL)",
    values: inEvent,
  },
  {
    name: "a search for a player's whole name",
    as: team,
    sql: "SELECT * FROM event_players($1, NULL, 50, (SELECT username FROM own_name))",
    values: inEvent,
  },
  {
    name: "one player's page in the console",
    as: admin,
    sql: "SELECT console_player_record($1, $2) AS answer",
    values: (world) => [world.me, request()],
  },
  {
    name: "the console's search for players",
    as: admin,
    sql: "SELECT console_player_search('username', 'full_', $1) AS answer",
    values: () => [request()],
  },
  {
    name: "the control room's feed",
    as: team,
    sql: "SELECT * FROM control_feed($1, 30)",
    values: inEvent,
  },
  {
    name: "the open cases",
    as: team,
    sql: "SELECT * FROM event_flags($1, true, NULL, 50)",
    values: inEvent,
  },
  {
    name: "one case",
    as: team,
    sql: "SELECT * FROM flag_detail($1, $2)",
    values: (world) => [world.event, world.thing("flag")],
  },
  {
    name: "who missed a quest item",
    as: team,
    sql: "SELECT * FROM quest_item_misses($1, $2)",
    values: (world) => [world.event, world.thing("item")],
  },
  {
    name: "the organizer's tickets",
    as: team,
    sql: "SELECT * FROM event_tickets($1, 'open', NULL, NULL, 50)",
    values: inEvent,
  },
  {
    name: "the organizer's submissions",
    as: team,
    sql: "SELECT * FROM event_submissions($1, 'pending', NULL, 50)",
    values: inEvent,
  },
  {
    name: "who asks to join",
    as: team,
    sql: "SELECT * FROM join_requests($1, NULL, 50)",
    values: (world) => [world.nextEvent],
  },
  {
    name: "the operators",
    as: team,
    sql: "SELECT * FROM event_operators($1)",
    values: (world) => [world.nextEvent],
  },
  {
    name: "a scan at a station",
    as: operator,
    sql: "SELECT * FROM operator_scan_subject($1, $2)",
    values: (world) => [world.thing("quest"), world.me],
    app: true,
  },
  {
    name: "an operator's search for a player",
    as: operator,
    sql: "SELECT * FROM operator_find_player($1, (SELECT username FROM own_name), NULL, $2)",
    values: (world) => [world.event, request()],
    app: true,
  },
  {
    name: "an operator's inbox",
    as: operator,
    sql: "SELECT * FROM operator_inbox($1, NULL, NULL, NULL, 30)",
    values: inEvent,
    app: true,
  },
  {
    name: "an operator's submissions",
    as: operator,
    sql: "SELECT * FROM operator_submissions($1, NULL, 50)",
    values: inEvent,
  },
  {
    name: "one ticket at the help desk",
    as: operator,
    sql: "SELECT * FROM operator_ticket($1, $2)",
    values: (world) => [world.event, world.thing("ticket")],
    app: true,
  },
  {
    name: "a scan at the prize desk",
    as: operator,
    sql: "SELECT * FROM desk_lookup($1, $2, 1)",
    values: (world) => [world.event, world.me],
    app: true,
  },
  {
    name: "the prize desk's search",
    as: operator,
    sql: "SELECT * FROM desk_find($1, (SELECT username FROM own_name), NULL, $2)",
    values: (world) => [world.event, request()],
    app: true,
  },
  {
    name: "what waits at the prize desk",
    as: operator,
    sql: "SELECT * FROM desk_waiting($1, NULL, 50)",
    values: inEvent,
    app: true,
  },
  {
    name: "a session's door",
    as: operator,
    sql: "SELECT session_check_in($1, $2, 1) AS answer",
    values: (world) => [world.thing("session"), world.me],
    app: true,
  },
  {
    name: "whom a player's code met",
    as: (world) => ({ playerId: world.other }),
    sql: "SELECT * FROM meet_pass_state($1)",
    values: (world) => [world.thing("pass")],
    app: true,
  },
];

/** The dashboard's answers that show a player, as the web asks for them. */
const PAGES: readonly Readonly<{ name: string; path: (world: World) => string }>[] = [
  { name: "the control room", path: ({ event }) => `${event}/control` },
  { name: "the players", path: ({ event }) => `${event}/players` },
  { name: "one player", path: ({ event, thing }) => `${event}/players/${thing("place")}` },
  { name: "the results", path: ({ event }) => `${event}/results` },
  { name: "the tickets", path: ({ event }) => `${event}/tickets` },
  { name: "the flags", path: ({ event }) => `${event}/flags` },
  { name: "one flag", path: ({ event, thing }) => `${event}/flags/${thing("flag")}` },
  { name: "the submissions", path: ({ event }) => `${event}/submissions` },
  {
    name: "who missed an item",
    path: ({ event, thing }) => `${event}/quest-items/${thing("item")}/misses`,
  },
  { name: "the join requests", path: ({ nextEvent }) => `${nextEvent}/join-requests` },
  { name: "the operators", path: ({ nextEvent }) => `${nextEvent}/operators` },
];

const BESIDE =
  "sends the free picture beside `equipment`, and the app draws what is worn from that";
const WRITES = "writes the free picture, answers none";
/**
 * Every function that reads the free picture itself, and why it does not say what is worn. A later read that shows a
 * player calls `worn_avatar` (and `worn_frame` where the web reads it) or says here why not.
 */
const FREE_PICTURE: Readonly<Record<string, string>> = {
  ranking_top: BESIDE,
  ranking_day_top: BESIDE,
  ranking_kept: BESIDE,
  ranking_rows: BESIDE,
  public_player_profile: "says the worn character or the free picture, each under its own name",
  own_blocks: "whom a player blocked: what they wear now is not shown to who blocked them",
  data_export_account: "the player's own data, as it is stored",
  inbox_rows: "helper: operator_inbox asks for the rows of its page",
  console_player_search: "helper: the page it finds first, whose rows then say what is worn",
  create_player: WRITES,
  equip_player: WRITES,
  erase_rows: WRITES,
  review_demo_seed_players: WRITES,
};

/** The same for the SQL that stands in the API's own files. */
const FREE_PICTURE_IN_CODE: Readonly<Record<string, string>> = {
  "players/profile.ts": "the player's own account",
  "players/sign-in.ts": "the player who signed in",
  "ranking/ranking.ts": BESIDE,
};
const API = join(import.meta.dirname, "../../src");

/** The API's files whose SQL reads a picture from the table of players itself. */
const pictureReaders = () =>
  readdirSync(API, { recursive: true, encoding: "utf8" })
    .filter((path) => path.endsWith(".ts") && !path.endsWith(".test.ts"))
    .filter((path) =>
      (readFileSync(join(API, path), "utf8").match(/`[^`]*`|"[^"\n]*"/g) ?? []).some(
        (text) => /\b(?:FROM|JOIN) player\b/.test(text) && /\bavatar\b/.test(text),
      ),
    );

/** Every object with a picture in an answer, however deep, by the name beside it. */
function facesIn(value: unknown, found = new Map<string, Face>()): Map<string, Face> {
  if (Array.isArray(value)) {
    for (const item of value) facesIn(item, found);
  } else if (value !== null && typeof value === "object" && !(value instanceof Date)) {
    const row = value as Row;
    if ("avatar" in row) {
      found.set(String(row["username"]), {
        avatar: row["avatar"],
        ...("frame" in row ? { frame: row["frame"] } : {}),
      });
    }
    for (const item of Object.values(row)) facesIn(item, found);
  }
  return found;
}

/**
 * The character a player wears is seen wherever somebody else sees them (migration 0256): one rule, `worn_avatar` and
 * `worn_frame`, behind every read. The whole world is one player with a row in every table, and one beside them.
 */
describe.skipIf(TEST_DATABASE_URL === undefined)(
  "what a player wears, wherever they are seen",
  () => {
    let db: TestDatabase;
    let pool: Pool;
    let full: FullPlayer;
    let world: World;

    const owner = async <T extends Row>(sql: string, values: unknown[] = []) =>
      (await db.owner.query<T>(sql, values)).rows;
    const one = async (sql: string, values: unknown[] = []): Promise<string> =>
      String((await owner<{ id: unknown }>(sql, values))[0]?.id);
    const ask = async (context: RequestContext, sql: string, values: unknown[] = []) => {
      const client: PoolClient = await pool.connect();
      try {
        return await withRequestContext(
          client,
          context,
          async () => (await client.query<Row>(sql, values)).rows,
        );
      } finally {
        client.release();
      }
    };
    const facesOf = async (read: Read) =>
      facesIn(
        await ask(
          read.as(world),
          read.sql.replace("(SELECT username FROM own_name)", `'${full.username}'`),
          read.values?.(world) ?? [],
        ),
      );
    /** Puts items on, null for none; both must be the player's own. */
    const wear = async (player: string, character: string | null, frame: string | null) => {
      await owner(
        `INSERT INTO player_equipment (player_id, character_id, frame_id) VALUES ($1, $2, $3)
         ON CONFLICT (player_id) DO UPDATE SET character_id = $2, frame_id = $3`,
        [player, character, frame],
      );
    };

    /** The event as it stands on its evening: results revealed, a finale over, two devices, an operator, open work. */
    async function furnish(): Promise<World> {
      const { player: me, other, event, org } = full;
      await owner("UPDATE player SET avatar = 'fox' WHERE id = $1", [me]);
      await owner("UPDATE player SET avatar = 'owl' WHERE id = $1", [other]);
      await owner("INSERT INTO player_xp (player_id) VALUES ($1) ON CONFLICT DO NOTHING", [other]);
      await owner(
        `INSERT INTO player_item (player_id, item_id, source, earned_at)
         SELECT p, i, 'questify', now()
         FROM unnest($1::uuid[]) p, unnest(ARRAY['level-4', 'level-2', 'character-oryx']) i
         ON CONFLICT DO NOTHING`,
        [[me, other]],
      );
      const nextEvent = await one(
        `INSERT INTO event (organizer_id, join_code, name_en, status, starts_at, ends_at)
         VALUES ($1, 'WORN2', 'Next Fest', 'live', now() - interval '1 hour', now() + interval '1 day') RETURNING id`,
        [org],
      );
      await owner(
        "INSERT INTO enrollment (organizer_id, event_id, player_id, status) VALUES ($1, $2, $3, 'pending')",
        [org, nextEvent, me],
      );
      // Who works at an event has no place in it: the seeded player's own post moves to the next event.
      await owner(
        "DELETE FROM staff_assignment_quest WHERE assignment_id IN (SELECT id FROM staff_assignment WHERE player_id = $1)",
        [me],
      );
      await owner("DELETE FROM staff_assignment WHERE player_id = $1", [me]);
      const helper = await one(
        "INSERT INTO player (username) VALUES ('worn_operator') RETURNING id",
      );
      for (const [where, who] of [
        [event, helper],
        [nextEvent, me],
      ]) {
        await owner(
          `INSERT INTO staff_assignment (organizer_id, event_id, player_id, abilities)
           VALUES ($1, $2, $3, ARRAY['scan_quests', 'award', 'hand_over', 'review', 'help_desk'])`,
          [org, where, who],
        );
      }
      const things = new Map<string, string>();
      const keep = async (name: string, sql: string, values: unknown[] = [event]) => {
        things.set(name, await one(sql, values));
      };
      await keep(
        "quest",
        "SELECT id FROM quest WHERE event_id = $1 AND type = 'enter_code' LIMIT 1",
      );
      await keep(
        "flag",
        `INSERT INTO flag (organizer_id, event_id, enrollment_id, kind, evidence)
         SELECT organizer_id, event_id, id, 'burst', '{"completions": []}' FROM enrollment
         WHERE event_id = $1 AND player_id = $2 RETURNING id`,
        [event, me],
      );
      await keep("place", "SELECT id FROM enrollment WHERE event_id = $1 AND player_id = $2", [
        event,
        me,
      ]);
      await keep("item", "SELECT id FROM quest_item WHERE event_id = $1");
      await keep("ticket", "SELECT id FROM ticket WHERE event_id = $1");
      await keep("session", "SELECT id FROM event_session WHERE event_id = $1");
      await keep("pass", "SELECT id FROM meet_pass WHERE event_id = $1");
      const staff = await addMember(db.owner, org, "owner");
      for (const kind of ["screen", "kiosk"]) {
        await keep(
          kind,
          `INSERT INTO paired_device (organizer_id, event_id, kind, quest_id, label, secret_hash, activated_at,
                                      paired_by_staff)
           VALUES ($1, $2, $3, $4, $3, $5, now(), $6) RETURNING id`,
          [org, event, kind, kind === "kiosk" ? things.get("quest") : null, randomBytes(32), staff],
        );
      }
      await owner(
        "INSERT INTO event_entitlement (event_id, organizer_id, feature) VALUES ($1, $2, 'bigScreen')",
        [event, org],
      );
      await owner(
        "INSERT INTO finale (event_id, organizer_id, starts_at) VALUES ($1, $2, now() - interval '5 minutes')",
        [event, org],
      );
      await owner(
        `WITH second AS (INSERT INTO final_rank (event_id, enrollment_id, rank)
                         SELECT event_id, id, 2 FROM enrollment WHERE event_id = $1 AND player_id = $2)
         INSERT INTO result_place (event_id, rank, enrollment_id, score, score_version)
         SELECT event_id, 2, id, 5, 2 FROM enrollment WHERE event_id = $1 AND player_id = $2`,
        [event, other],
      );
      await owner(
        "UPDATE event_result SET revealed_at = now(), claim_until = now() + interval '1 day' WHERE event_id = $1",
        [event],
      );
      const console = await one(
        `INSERT INTO staff_user (email, password_hash, platform_role) VALUES ('worn@questify.test', 'h', 'admin')
         RETURNING id`,
      );
      return {
        me,
        other,
        event,
        nextEvent,
        thing: (name) => things.get(name) ?? "",
        team: { organizerId: org, staffUserId: staff },
        operator: { playerId: helper },
        admin: { isAdmin: true, staffUserId: console },
      };
    }

    beforeAll(async () => {
      db = await createTestDatabase();
      pool = new Pool({ connectionString: db.appUrl, max: 4 });
      full = await seedFullPlayer(db.owner);
      world = await furnish();
    });
    beforeEach(async () => {
      await wear(world.me, "level-4", "level-2");
    });
    afterAll(async () => {
      await pool.end();
      await db.close();
    });

    it.each(READS)("shows it in $name", async (read) => {
      const seen = async () => (await facesOf(read)).get(full.username);
      const face = (avatar: string, frame: string | null): Face =>
        read.app === true ? { avatar } : { avatar, frame };
      expect(await seen()).toEqual(face("chest", "frame-01"));
      await wear(world.me, null, "level-2");
      expect(await seen()).toEqual(face("fox", "frame-01"));
      await wear(world.me, "character-oryx", null);
      expect(await seen()).toEqual(face("oryx", null));
      await owner("DELETE FROM player_equipment WHERE player_id = $1", [world.me]);
      expect(await seen()).toEqual(face("fox", null));
    });

    describe("in the dashboard", () => {
      let test: TestApp;
      let cookie = "";

      beforeAll(async () => {
        test = await startApp(db);
        const staff = await createStaff(db.owner, { email: "editor@worn.test" });
        await owner(
          "INSERT INTO organizer_member (organizer_id, staff_user_id, role) VALUES ($1, $2, 'editor')",
          [full.org, staff],
        );
        cookie = await signInFully(test, "editor@worn.test");
      });
      afterAll(async () => {
        await test.close();
      });

      it.each(PAGES)("says both under the same names in $name", async ({ path }) => {
        const answer = await test.app.inject({
          method: "GET",
          url: `/v1/organizers/${full.org}/events/${path(world)}`,
          headers: withSession(cookie),
        });
        expect(answer.statusCode).toBe(200);
        expect(facesIn(answer.json()).get(full.username)).toEqual({
          avatar: "chest",
          frame: "frame-01",
        });
      });
    });

    it("leaves everybody else in the same answer as they are", async () => {
      for (const name of [
        "the organizer's players",
        "the control room's feed",
        "the organizer's results",
      ]) {
        const read = READS.find((each) => each.name === name) as Read;
        const others = [...(await facesOf(read))].filter(([username]) =>
          username.startsWith("other_"),
        );
        expect(others.map(([, face]) => face)).toEqual([{ avatar: "owl", frame: null }]);
      }
    });

    it("names who was met by what they wear, and nobody while a code still waits", async () => {
      const met = () =>
        owner<{ other_username: string; other_avatar: string }>(
          `SELECT * FROM meet_answer((SELECT m FROM meeting m WHERE m.event_id = $1), false)`,
          [world.event],
        );
      expect((await met()).map((row) => row.other_avatar)).toEqual(["owl"]);
      await wear(world.other, "character-oryx", null);
      expect((await met()).map((row) => row.other_avatar)).toEqual(["oryx"]);
      await wear(world.other, null, null);
      const waiting = await one(
        `INSERT INTO meet_pass (organizer_id, event_id, quest_id, enrollment_id, token_hash, expires_at)
         SELECT organizer_id, event_id, quest_id, enrollment_id, $2, now() + interval '1 minute' FROM meet_pass
         WHERE event_id = $1 LIMIT 1 RETURNING id`,
        [world.event, randomBytes(32)],
      );
      expect(
        await ask({ playerId: world.other }, "SELECT * FROM meet_pass_state($1)", [waiting]),
      ).toEqual([{ state: "open", username: null, avatar: null, points: null }]);
    });

    it("says it in the season's ranking by XP, beside the equipment", async () => {
      const [row] = await owner<{ answer: Row }>("SELECT xp_board_row($1, 1, 10) AS answer", [
        world.me,
      ]);
      expect(row?.answer).toMatchObject({
        username: full.username,
        avatar: "chest",
        equipment: { character: { visualKey: "chest" }, frame: { visualKey: "frame-01" } },
      });
      expect(row?.answer).not.toHaveProperty("frame");
      const [nobody] = await owner("SELECT xp_board_row($1, 1, 10) AS answer", [randomUUID()]);
      expect(nobody).toEqual({ answer: null });
    });

    it("hides a blocked player's frame with their picture and name", async () => {
      await wear(world.other, "character-oryx", "level-2");
      const results = await ask({ playerId: world.me }, "SELECT * FROM event_results($1)", [
        world.event,
      ]);
      await wear(world.other, null, null);
      expect(
        results.map(({ rank, username, avatar, frame, hidden }) => [
          rank,
          username,
          avatar,
          frame,
          hidden,
        ]),
      ).toEqual([
        [1, full.username, "chest", "frame-01", false],
        [2, null, null, null, true],
      ]);
    });

    it("is behind every read that shows a picture, or the read says why not", async () => {
      // What is given to the rule and the name of the answer's field are taken out first. An `avatar` that is left is
      // read past the rule, also in a function that asks it somewhere else.
      const rows = await owner<{ proname: string }>(
        `SELECT DISTINCT p.proname FROM pg_proc p
         WHERE p.pronamespace = 'public'::regnamespace
           AND regexp_replace(p.prosrc, $1, '', 'g') ~ '\\mavatar\\M'`,
        ["\\mworn_avatar\\([^()]*\\)|'avatar'|--[^\\n]*"],
      );
      expect(rows.map((row) => row.proname).toSorted()).toEqual(
        Object.keys(FREE_PICTURE).toSorted(),
      );
      expect(pictureReaders().toSorted()).toEqual(Object.keys(FREE_PICTURE_IN_CODE).toSorted());
    });

    it("is no door of its own: the API cannot ask for one player's look", async () => {
      for (const sql of ["SELECT worn_avatar($1, 'fox')", "SELECT worn_frame($1)"]) {
        await expect(ask({ playerId: world.other }, sql, [world.me])).rejects.toMatchObject({
          code: "42501",
        });
      }
    });
  },
);
