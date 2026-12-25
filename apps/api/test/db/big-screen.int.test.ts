import { randomBytes, randomUUID } from "node:crypto";
import { Pool, type PoolClient } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withRequestContext, type RequestContext } from "#src/db/context";
import {
  TEST_DATABASE_URL,
  addMember,
  createTestDatabase,
  seedTwoTenants,
  type TestDatabase,
} from "#test/support/test-db";

type Row = Record<string, unknown>;
type Pending = Readonly<{ secret: Buffer; code: Buffer }>;
type Plan = Readonly<{ scenes: string[]; offered: string[]; enabled: boolean }>;
type Ranking = Readonly<{
  shut: string | null;
  names?: string;
  recent?: number;
  rows?: readonly Readonly<{
    place: number;
    username: string;
    avatar: string;
    frame: string | null;
    score: number;
    fullName?: string;
  }>[];
}>;
type Community = Readonly<{ shut: string | null; goal?: Row | null }>;
type PollScene = Readonly<{ shut: string | null; poll?: Row | null }>;

const SIX = ["ranking", "join", "community", "poll", "photo", "sponsors"];
const DOORS = [
  "screen_ranking",
  "screen_join",
  "screen_community",
  "screen_poll",
  "screen_sponsors",
];
/** The join scene's answer when nobody can join: the same reason twice, for the reader of either name. */
const notJoinable = (reason: string) => ({ shut: reason, closed: reason });
/** The ranking scene of an event nobody has played in. */
const NO_ROWS = { shut: null, recent: 0, rows: [] };

const refusal = async (work: Promise<unknown>): Promise<string> => {
  try {
    await work;
    return "none";
  } catch (error) {
    const pg = error as { code?: string; detail?: string };
    const detail =
      pg.detail === undefined || pg.detail === "" || /^[0-9]/.test(pg.code ?? "")
        ? ""
        : `:${pg.detail}`;
    return `${pg.code}${detail}`;
  }
};
const as = (player: string): RequestContext => ({ playerId: player });
const hash = (): Buffer => randomBytes(32);
const usernames = (ranking: Ranking) => (ranking.rows ?? []).map((row) => row.username);
const text = (en: string) => ({ en });
const OPTIONS = [
  { id: "a", text: text("Robots") },
  { id: "b", text: text("Space") },
  { id: "c", text: text("Oceans") },
];
const livePoll = (results: "after_vote" | "at_close" | "never") => ({
  options: OPTIONS,
  live: { choices: "one", results, minutes: 5 },
});

/**
 * The big screen's scenes in the database (T-504, migration 0083, ADR-365): the picked list and its refusals, the
 * screen's own view, the ranking scene (the board's rule, the ten), the community scene (the cached progress, no reward),
 * the poll scene (the results policy as a table, who may be shown) and what a device of another kind, a revoked one or an
 * outsider can read.
 */
describe.skipIf(TEST_DATABASE_URL === undefined)("big screen (database)", () => {
  let db: TestDatabase;
  let pool: Pool;
  let ids: Awaited<ReturnType<typeof seedTwoTenants>>;
  let ownerA = "";
  let ownerB = "";
  let counter = 0;

  beforeAll(async () => {
    db = await createTestDatabase();
    pool = new Pool({ connectionString: db.appUrl, max: 8 });
    ids = await seedTwoTenants(db.owner);
    ownerA = await addMember(db.owner, ids.orgA, "owner");
    ownerB = await addMember(db.owner, ids.orgB, "owner");
  });
  afterAll(async () => {
    await pool.end();
    await db.close();
  });

  const owner = async <T extends Row>(sql: string, values: unknown[] = []) =>
    (await db.owner.query<T>(sql, values)).rows;
  const query = async <T extends Row>(
    context: RequestContext,
    sql: string,
    values: unknown[] = [],
  ) => {
    const client: PoolClient = await pool.connect();
    try {
      return await withRequestContext(
        client,
        context,
        async () => (await client.query<T>(sql, values)).rows,
      );
    } finally {
      client.release();
    }
  };
  const teamA = (): RequestContext => ({ organizerId: ids.orgA, staffUserId: ownerA });
  const teamB = (): RequestContext => ({ organizerId: ids.orgB, staffUserId: ownerB });

  /** A live event of organizer A with the big-screen add-on unlocked (unless `addon` is false). */
  const newEvent = async (fields: Readonly<{ status?: string; addon?: boolean }> = {}) => {
    counter += 1;
    const [event] = await owner<{ id: string }>(
      `INSERT INTO event (organizer_id, join_code, name_en, status, starts_at, ends_at)
       VALUES ($1, $2, 'Screen Fest', $3, now() - interval '2 hours', now() + interval '1 day') RETURNING id`,
      [ids.orgA, `BSC${counter}`, fields.status ?? "live"],
    );
    if (fields.addon !== false) {
      await owner(
        "INSERT INTO event_entitlement (event_id, organizer_id, feature) VALUES ($1, $2, 'bigScreen')",
        [event?.id, ids.orgA],
      );
    }
    return event?.id ?? "";
  };
  const codeOf = async (event: string) =>
    (await owner<{ join_code: string }>("SELECT join_code FROM event WHERE id = $1", [event]))[0]
      ?.join_code;
  const setFeature = (event: string, feature: string, enabled: boolean) =>
    owner(
      `UPDATE event SET config = jsonb_set(coalesce(config, '{}'::jsonb), '{features}',
                                           coalesce(config -> 'features', '{}'::jsonb) || $2::jsonb) WHERE id = $1`,
      [event, JSON.stringify({ [feature]: enabled })],
    );
  const newPlayer = async (event: string, points = 0, email?: string) => {
    counter += 1;
    const [player] = await owner<{ id: string }>(
      "INSERT INTO player (username, avatar) VALUES ($1, 'fox') RETURNING id",
      [`bs_player_${counter}`],
    );
    await owner("INSERT INTO player_contact (player_id, email) VALUES ($1, $2)", [
      player?.id,
      email ?? `bs${counter}@najd.sa`,
    ]);
    const [made] = await owner<{ id: string }>(
      `INSERT INTO enrollment (organizer_id, event_id, player_id) VALUES ($1, $2, $3) RETURNING id`,
      [ids.orgA, event, player?.id],
    );
    if (points > 0) {
      await award(event, made?.id ?? "", points);
    }
    return { player: player?.id ?? "", enrollment: made?.id ?? "" };
  };
  const award = (event: string, enrollment: string, points: number) =>
    owner(
      `INSERT INTO ledger_entry (organizer_id, event_id, enrollment_id, kind, score_delta, balance_delta, actor,
                                 staff_user_id)
       VALUES ($1, $2, $3, 'award', $4, $4, 'staff', $5)`,
      [ids.orgA, event, enrollment, points, ownerA],
    );
  const openRequest = async (kind: string): Promise<Pending> => {
    const pending = { secret: hash(), code: hash() };
    await query({}, "SELECT * FROM open_device_request($1, $2, $3, 'Chrome on Android')", [
      pending.secret,
      pending.code,
      kind,
    ]);
    return pending;
  };
  /** A device of `kind` paired by the team for the event and activated: its id. */
  const device = async (event: string, kind = "screen", quest: string | null = null) => {
    const pending = await openRequest(kind);
    const [claimed] = await query<{ id: string }>(
      teamA(),
      "SELECT team_claim_device($1, $2, $3, $4, 'Hall TV', $5) AS id",
      [pending.code, event, kind, quest, randomUUID()],
    );
    await query({}, "SELECT activate_device($1, $2)", [pending.secret, hash()]);
    return claimed?.id ?? "";
  };
  const read = async <T>(deviceId: string, fn: string): Promise<T> =>
    (await query<{ r: T }>({ deviceId }, `SELECT ${fn}() AS r`))[0]?.r as T;
  const joinScene = (screen: string) => read<Row>(screen, "screen_join");
  const sponsorsScene = (screen: string) => read<Row>(screen, "screen_sponsors");
  /** Stores the looks a layout holds (`config.layout.looks`), whatever shape they have. */
  const withLooks = (event: string, looks: unknown) =>
    owner(
      `UPDATE event SET config = jsonb_set(coalesce(config, '{}'::jsonb), '{layout}',
                                           jsonb_build_object('looks', $2::jsonb)) WHERE id = $1`,
      [event, JSON.stringify(looks)],
    );
  /** What the ranking scene sends for the first row (its keys, every place and the whole body) on a fresh screen. */
  const keysOfFirstRow = async (event: string) => {
    const ranking = await read<Ranking>(await device(event), "screen_ranking");
    expect(ranking.shut).toBeNull();
    return {
      keys: Object.keys(ranking.rows?.[0] ?? {}).toSorted(),
      places: ranking.rows?.map((row) => row.place),
      body: JSON.stringify(ranking),
    };
  };
  const plan = async (event: string, team = teamA()) =>
    (await query<{ r: Plan }>(team, "SELECT event_big_screen($1) AS r", [event]))[0]?.r as Plan;
  const save = async (event: string, scenes: string[] | null, team = teamA()) =>
    (
      await query<{ r: Plan }>(team, "SELECT set_big_screen($1, $2, $3) AS r", [
        event,
        scenes,
        randomUUID(),
      ])
    )[0]?.r as Plan;
  const goal = async (event: string, fields: Row = {}) => {
    const [made] = await owner<{ id: string }>(
      `INSERT INTO community_goal (organizer_id, event_id, title_en, measure, target, starts_at, ends_at, status,
                                   settled_until, progress, final_at)
       VALUES ($1, $2, 'Light the tower', 'points', 100, now() - interval '1 hour', now() + interval '1 hour', $3,
               now(), $4, $5) RETURNING id`,
      [
        ids.orgA,
        event,
        fields["status"] ?? "running",
        fields["progress"] ?? 40,
        fields["finalAt"] ?? null,
      ],
    );
    return made?.id ?? "";
  };
  const step = async (event: string, goalId: string, threshold: number, isGoal: boolean) => {
    const [made] = await owner<{ id: string }>(
      `INSERT INTO community_step (event_id, goal_id, threshold, is_goal, reward, points)
       VALUES ($1, $2, $3, $4, 'points', 25) RETURNING id`,
      [event, goalId, threshold, isGoal],
    );
    return made?.id ?? "";
  };

  const setStatus = (event: string, status: string) =>
    owner(
      `UPDATE event SET status = $2,
              starts_at = now() + CASE $2 WHEN 'scheduled' THEN interval '1 hour' ELSE interval '-3 hours' END,
              ends_at = now() + CASE $2 WHEN 'ended' THEN interval '-1 hour' ELSE interval '1 day' END
       WHERE id = $1`,
      [event, status],
    );
  const sponsor = async (event: string, fields: Row): Promise<string> => {
    const [made] = await owner<{ id: string }>(
      `INSERT INTO sponsor (organizer_id, event_id, name_ar, name_en, tier, logo, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [
        ids.orgA,
        event,
        fields["name_ar"] ?? null,
        fields["name_en"] ?? null,
        fields["tier"] ?? "gold",
        fields["logo"] ?? null,
        ownerA,
      ],
    );
    return made?.id ?? "";
  };
  /** An uploaded picture of an event, in use (`stored`) or still being uploaded; its id and storage key. */
  const image = async (event: string, state: "stored" | "reserved" = "stored") => {
    const id = randomUUID();
    const key = `o/${ids.orgA}/e/${event}/logo/${id}.png`;
    await owner(
      `INSERT INTO media_object (id, organizer_id, event_id, purpose, key, state, bytes, width, height, stored_at,
                                 request_key, format, uploaded_by_staff)
       VALUES ($1, $2, $3, 'logo', $4, $5, CASE WHEN $5 = 'stored' THEN 900 END, CASE WHEN $5 = 'stored' THEN 200 END,
               CASE WHEN $5 = 'stored' THEN 80 END, CASE WHEN $5 = 'stored' THEN now() END, $6, 'png', $7)`,
      [id, ids.orgA, event, key, state, randomUUID(), ownerA],
    );
    return { id, key };
  };

  const category = async (event: string, rules: Row = {}) => {
    const [made] = await owner<{ id: string }>(
      "INSERT INTO category (event_id, name_en) VALUES ($1, 'Polls') RETURNING id",
      [event],
    );
    for (const [column, value] of Object.entries(rules)) {
      await owner(`UPDATE category SET ${column} = $2 WHERE id = $1`, [made?.id, value]);
    }
    return made?.id ?? "";
  };
  /** One new player's finish of a new quest, `minutes` ago. */
  const finish = async (event: string, minutes: number) => {
    const { enrollment } = await newPlayer(event);
    const [quest] = await owner<{ id: string }>(
      `INSERT INTO quest (event_id, category_id, type, title_en, points)
       VALUES ($1, $2, 'scan_qr', 'Secret stop', 10) RETURNING id`,
      [event, await category(event)],
    );
    await owner(
      `INSERT INTO quest_completion (organizer_id, event_id, enrollment_id, quest_id, occurrence, method,
                                     idempotency_key, created_at)
       VALUES ($1, $2, $3, $4, 1, 'qr', $5, now() - $6::float * interval '1 minute')`,
      [ids.orgA, event, enrollment, quest?.id, randomUUID(), minutes],
    );
  };
  /** A sent poll opened a minute ago, closing in `closesIn` minutes (negative: closed that long ago). */
  const poll = async (
    event: string,
    results: "after_vote" | "at_close" | "never",
    fields: Readonly<{
      category?: string;
      closesIn?: number;
      sent?: boolean;
      live?: boolean;
    }> = {},
  ) => {
    const config = fields.live === false ? { options: OPTIONS } : livePoll(results);
    const sent = fields.sent !== false && fields.live !== false;
    const [made] = await owner<{ id: string }>(
      `INSERT INTO quest (event_id, category_id, type, title_en, points, type_config, visible)
       VALUES ($1, $2, 'vote', 'Pick one', 10, $3, $4) RETURNING id`,
      [
        event,
        fields.category ?? (await category(event)),
        JSON.stringify(config),
        fields.live === false,
      ],
    );
    if (sent) {
      await query(teamA(), "SELECT * FROM send_poll($1, $2, $3)", [event, made?.id, randomUUID()]);
    }
    return made?.id ?? "";
  };
  const vote = async (event: string, quest: string, option: string) => {
    const who = await newPlayer(event);
    await query(as(who.player), "SELECT * FROM vote_quest($1, $2, $3)", [
      quest,
      [option],
      randomUUID(),
    ]);
  };
  const move = (quest: string, openedAgo: number, closesIn: number) =>
    owner(
      `UPDATE quest SET opens_at = now() - $2::int * interval '1 minute',
                        closes_at = now() + $3::int * interval '1 minute' WHERE id = $1`,
      [quest, openedAgo, closesIn],
    );
  const pollOf = async (screen: string) =>
    (await read<PollScene>(screen, "screen_poll")).poll as Row | null;

  describe("the picked scenes (FR-631, FR-1612)", () => {
    it("starts as every scene in order, and saves a pick in the order given", async () => {
      const event = await newEvent();
      expect(await plan(event)).toEqual({
        scenes: ["ranking", "join", "community", "poll"],
        offered: ["ranking", "join", "community", "poll", "photo"],
        enabled: true,
      });
      expect((await save(event, ["poll", "ranking"])).scenes).toEqual(["poll", "ranking"]);
      expect((await save(event, ["community"])).scenes).toEqual(["community"]);
      expect((await plan(event)).scenes).toEqual(["community"]);
      expect(await owner("SELECT scenes FROM big_screen WHERE event_id = $1", [event])).toEqual([
        { scenes: ["community"] },
      ]);
    });

    it("may be empty, and audits the scene names only", async () => {
      const event = await newEvent();
      await save(event, ["ranking", "poll"]);
      expect((await save(event, [])).scenes).toEqual([]);
      const audit = await owner<{ before: Row; after: Row; actor_id: string }>(
        `SELECT before, after, actor_id FROM audit_log WHERE action = 'big_screen.update' AND event_id = $1
         ORDER BY id DESC LIMIT 1`,
        [event],
      );
      expect(audit[0]).toEqual({
        before: { scenes: ["ranking", "poll"] },
        after: { scenes: [] },
        actor_id: ownerA,
      });
    });

    it.each([
      ["an unknown scene", ["photos"], "BS422:scenes"],
      ["a repeated scene", ["poll", "poll"], "BS422:scenes"],
      ["seven scenes", [...SIX, "ranking"], "BS422:scenes"],
      ["no list", null, "BS422:scenes"],
    ])("refuses %s", async (_name, scenes, expected) => {
      const event = await newEvent();
      expect(await refusal(save(event, scenes as string[] | null))).toBe(expected);
      expect(await owner("SELECT 1 FROM big_screen WHERE event_id = $1", [event])).toEqual([]);
    });

    it("does not offer the ranking while the event's ranking is off, and refuses to save it", async () => {
      const event = await newEvent();
      await save(event, ["ranking", "poll"]);
      await setFeature(event, "ranking", false);
      expect(await plan(event)).toEqual({
        scenes: ["poll"],
        offered: ["join", "community", "poll", "photo"],
        enabled: true,
      });
      expect(await refusal(save(event, ["ranking"]))).toBe("BS422:ranking_off");
      expect((await save(event, ["poll", "community"])).scenes).toEqual(["poll", "community"]);
      await setFeature(event, "ranking", true);
      expect((await plan(event)).offered).toEqual([
        "ranking",
        "join",
        "community",
        "poll",
        "photo",
      ]);
    });

    it("does not offer the ranking while the platform's ranking switch is off", async () => {
      const event = await newEvent();
      await owner(
        `INSERT INTO platform_setting (key, value) VALUES ('features', '{"ranking":{"enabled":false}}')
         ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
      );
      try {
        expect((await plan(event)).offered).toEqual(["join", "community", "poll", "photo"]);
        expect(await refusal(save(event, ["ranking"]))).toBe("BS422:ranking_off");
      } finally {
        await owner("DELETE FROM platform_setting WHERE key = 'features'");
      }
    });

    it("offers how to join while a QR or a link may be used and the event is not over (ADR-855)", async () => {
      const event = await newEvent();
      await save(event, ["join", "poll"]);
      for (const [methods, offered] of [
        [["code"], false],
        [["code", "public_list"], false],
        [["qr"], true],
        [["link", "code"], true],
      ] as const) {
        await owner("UPDATE event SET access = 'public', join_methods = $2 WHERE id = $1", [
          event,
          methods,
        ]);
        const now = await plan(event);
        expect(now.offered.includes("join"), methods.join()).toBe(offered);
        // The saved pick stays as it was; what it runs follows what is offered.
        expect(now.scenes, methods.join()).toEqual(offered ? ["join", "poll"] : ["poll"]);
        expect(await refusal(save(event, ["join", "poll"])), methods.join()).toBe(
          offered ? "none" : "BS422:join_off",
        );
      }
      await setStatus(event, "ended");
      expect((await plan(event)).offered).not.toContain("join");
    });

    it("offers the sponsors while there is one, and keeps a saved pick through a time without any", async () => {
      const event = await newEvent();
      expect(await refusal(save(event, ["sponsors"]))).toBe("BS422:no_sponsors");
      const id = await sponsor(event, { name_en: "Najd Bank" });
      expect(await plan(event)).toMatchObject({
        scenes: ["ranking", "join", "community", "poll", "sponsors"],
        offered: SIX,
      });
      expect((await save(event, SIX.toReversed())).scenes).toEqual(SIX.toReversed());
      await owner("DELETE FROM sponsor WHERE id = $1", [id]);
      expect((await plan(event)).scenes).toEqual(SIX.toReversed().slice(1));
      await sponsor(event, { name_en: "Najd Bank" });
      expect((await plan(event)).scenes).toEqual(SIX.toReversed());
    });

    it("does not offer another event's sponsors", async () => {
      await sponsor(await newEvent(), { name_en: "Elsewhere" });
      expect((await plan(await newEvent())).offered).not.toContain("sponsors");
    });

    it("refuses a save while the add-on is not active, and says so on the page", async () => {
      const event = await newEvent({ addon: false });
      expect((await plan(event)).enabled).toBe(false);
      expect(await refusal(save(event, ["poll"]))).toBe("BS403");
    });

    it("answers another organizer's event, an unknown one and no team at all as not found", async () => {
      const event = await newEvent();
      for (const context of [teamB(), {} as RequestContext]) {
        expect(await refusal(plan(event, context))).toBe("AN404");
        expect(await refusal(save(event, ["poll"], context))).toBe("AN404");
      }
      expect(await refusal(plan(randomUUID()))).toBe("AN404");
      expect(await owner("SELECT 1 FROM big_screen WHERE event_id = $1", [event])).toEqual([]);
    });

    it("is kept with its event's setup and goes with the event", async () => {
      const event = await newEvent();
      await save(event, ["poll"]);
      await owner("DELETE FROM event WHERE id = $1", [event]);
      expect(await owner("SELECT 1 FROM big_screen WHERE event_id = $1", [event])).toEqual([]);
    });
  });

  describe("the screen's own view", () => {
    it("carries the running scenes, and shuts with feature_off or event_ended", async () => {
      const event = await newEvent();
      const screen = await device(event);
      await save(event, ["poll", "ranking"]);
      expect(await read<Row>(screen, "device_view")).toMatchObject({
        kind: "screen",
        shut: null,
        scenes: ["poll", "ranking"],
      });
      await setFeature(event, "ranking", false);
      expect((await read<Row>(screen, "device_view"))["scenes"]).toEqual(["poll"]);
      await owner(
        "UPDATE event SET status = 'ended', starts_at = now() - interval '3 hours', ends_at = now() - interval '1 hour' WHERE id = $1",
        [event],
      );
      expect(await read<Row>(screen, "device_view")).toMatchObject({
        shut: "event_ended",
        scenes: null,
      });
      const bare = await device(await newEvent({ addon: false }));
      expect(await read<Row>(bare, "device_view")).toMatchObject({
        shut: "feature_off",
        scenes: null,
      });
    });

    it("carries the event's own words to a big screen (FR-942)", async () => {
      const event = await newEvent();
      const screen = await device(event);
      expect((await read<Row>(screen, "device_view"))["terms"]).toBeNull();
      const terms = {
        currency: {
          icon: "gem",
          ar: { one: "جوهرة", many: "جواهر" },
          en: { one: "gem", many: "gems" },
        },
      };
      await owner(
        `UPDATE event SET config = jsonb_set(coalesce(config, '{}'::jsonb), '{terms}', $2::jsonb) WHERE id = $1`,
        [event, JSON.stringify(terms)],
      );
      expect((await read<Row>(screen, "device_view"))["terms"]).toEqual(terms);
    });

    it("carries the event's code while someone can join by typing it (ADR-855)", async () => {
      const event = await newEvent();
      const screen = await device(event);
      const code = await codeOf(event);
      const shown = async () => (await read<Row>(screen, "device_view"))["join"];
      expect(await shown()).toBe(code);
      for (const [status, expected] of [
        ["scheduled", code],
        ["draft", null],
        ["ended", null],
        ["live", code],
      ] as const) {
        await setStatus(event, status);
        expect(await shown(), status).toBe(expected);
      }
      await owner("UPDATE event SET join_methods = '{qr,link}' WHERE id = $1", [event]);
      expect(await shown()).toBeNull();
      await owner("UPDATE event SET join_methods = '{code}' WHERE id = $1", [event]);
      expect(await shown()).toBe(code);
      await owner("DELETE FROM event_entitlement WHERE event_id = $1", [event]);
      expect(await shown()).toBeNull();
    });

    it("carries no code while Questify has suspended the event or paused its organizer", async () => {
      const event = await newEvent();
      const screen = await device(event);
      const shown = async () => (await read<Row>(screen, "device_view"))["join"];
      await owner(
        "UPDATE event SET suspended_at = now(), suspended_by = $2, suspension_reason = 'For a test run' WHERE id = $1",
        [event, ownerA],
      );
      expect(await shown()).toBeNull();
      await owner(
        "UPDATE event SET suspended_at = NULL, suspended_by = NULL, suspension_reason = NULL WHERE id = $1",
        [event],
      );
      expect(await shown()).toBe(await codeOf(event));
      await owner(
        `UPDATE organizer SET status = 'paused', suspended_at = now(), suspended_by = $2,
                              suspension_reason = 'For a test run' WHERE id = $1`,
        [ids.orgA, ownerA],
      );
      try {
        expect(await shown()).toBeNull();
      } finally {
        await owner(
          `UPDATE organizer SET status = 'active', suspended_at = NULL, suspended_by = NULL, suspension_reason = NULL
           WHERE id = $1`,
          [ids.orgA],
        );
      }
    });

    it("gives a station no scenes, no code and no words", async () => {
      const event = await newEvent();
      const [quest] = await owner<{ id: string }>(
        `INSERT INTO quest (event_id, category_id, type, title_en, points, verification)
         SELECT $1, c.id, 'scan_qr', 'Gate', 10, ARRAY['screen_qr'] FROM category c WHERE c.event_id = $1 LIMIT 1
         RETURNING id`,
        [event],
      );
      const station = await device(event, "station", quest?.id ?? null);
      expect(await read<Row>(station, "device_view")).toMatchObject({
        scenes: null,
        join: null,
        terms: null,
      });
    });
  });

  /** An event asking the Full name field, with three players: told it would show to everyone, not told, told staff. */
  const namedEvent = async (display: string, audience: string) => {
    const event = await newEvent();
    const [field] = await owner<{ id: string }>(
      `INSERT INTO event_join_field (organizer_id, event_id, kind, position)
       VALUES ($1, $2, 'full_name', 0) RETURNING id`,
      [ids.orgA, event],
    );
    const told = await newPlayer(event, 300);
    const untold = await newPlayer(event, 200);
    const staffOnly = await newPlayer(event, 100);
    for (const [player, notice, name] of [
      [told, "everyone", "Sara Ahmed"],
      [untold, null, "Layla Hassan"],
      [staffOnly, "staff", "Khalid Omar"],
    ] as const) {
      await owner("UPDATE enrollment SET name_notice = $2 WHERE id = $1", [
        player.enrollment,
        notice,
      ]);
      await owner(
        `INSERT INTO join_answer (enrollment_id, field_id, organizer_id, event_id, value)
         VALUES ($1, $2, $3, $4, $5)`,
        [player.enrollment, field?.id, ids.orgA, event, name],
      );
    }
    await owner("UPDATE event SET name_display = $2, name_audience = $3 WHERE id = $1", [
      event,
      display,
      audience,
    ]);
    return event;
  };

  describe("the ranking scene (FR-632)", () => {
    it("shows the ten best in the board's order, with a username, an avatar and points only", async () => {
      const event = await newEvent();
      const screen = await device(event);
      const players = [];
      for (let points = 1; points <= 12; points += 1) {
        players.push(await newPlayer(event, points * 10));
      }
      await newPlayer(event, 120);
      const ranking = await read<Ranking>(screen, "screen_ranking");
      expect(ranking.rows).toHaveLength(10);
      expect(ranking.rows?.map((row) => row.place)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
      expect(ranking.rows?.map((row) => row.score)).toEqual([
        120, 120, 110, 100, 90, 80, 70, 60, 50, 40,
      ]);
      // The tie goes to who reached the points first (the board's rule), not to the later player.
      expect(ranking.rows?.[0]?.username).toBe(
        (
          await owner<{ username: string }>("SELECT username FROM player WHERE id = $1", [
            players[11]?.player,
          ])
        )[0]?.username,
      );
      expect(ranking.rows?.[1]?.username).not.toBe(ranking.rows?.[0]?.username);
      expect(Object.keys(ranking.rows?.[0] ?? {}).toSorted()).toEqual([
        "avatar",
        "frame",
        "place",
        "score",
        "username",
      ]);
      expect(ranking.rows?.[0]?.avatar).toBe("fox");
    });

    describe("full names (T-615, FR-1842, ADR-400)", () => {
      it("sends the full name of a player told it would show, with how the screen names players", async () => {
        const event = await namedEvent("both", "everyone");
        const ranking = await read<Ranking>(await device(event), "screen_ranking");
        expect(ranking.names).toBe("both");
        expect(ranking.rows?.map((row) => row.fullName)).toEqual([
          "Sara Ahmed",
          undefined,
          undefined,
        ]);
        expect(JSON.stringify(ranking)).not.toMatch(/Layla|Khalid/);
        expect(ranking.rows?.[0]?.score).toBe(300);
      });

      it("keeps the full name and no score on an event set to places only", async () => {
        const event = await namedEvent("full_name", "everyone");
        await withLooks(event, { ranking: { layout: "list", scores: "rank_only" } });
        const ranking = await read<Ranking>(await device(event), "screen_ranking");
        expect(ranking.names).toBe("full_name");
        expect(ranking.rows?.[0]).toEqual({
          place: 1,
          username: expect.any(String),
          avatar: "fox",
          frame: null,
          fullName: "Sara Ahmed",
        });
      });

      it("sends no name and no mode while only the staff are to see it, or the event shows usernames", async () => {
        for (const [display, audience] of [
          ["both", "staff"],
          ["full_name", "staff"],
          ["username", "everyone"],
        ] as const) {
          const event = await namedEvent(display, audience);
          const ranking = await read<Ranking>(await device(event), "screen_ranking");
          expect(JSON.stringify(ranking), `${display}/${audience}`).not.toMatch(
            /Sara|Layla|Khalid|fullName|names/,
          );
          expect(ranking.rows).toHaveLength(3);
        }
      });
    });

    describe("on an event set to places only (FR-1832, ADR-396)", () => {
      it("leaves the score out of every row, keeping the places, the players and the order", async () => {
        const event = await newEvent();
        const first = await newPlayer(event, 910);
        await newPlayer(event, 870);
        await withLooks(event, { ranking: { layout: "podium", scores: "rank_only" } });
        const hidden = await keysOfFirstRow(event);
        expect(hidden.keys).toEqual(["avatar", "frame", "place", "username"]);
        expect(hidden.places).toEqual([1, 2]);
        expect(hidden.body).not.toMatch(/910|870|score/);
        const ranking = await read<Ranking>(await device(event), "screen_ranking");
        const [name] = await owner<{ username: string }>(
          "SELECT username FROM player WHERE id = $1",
          [first.player],
        );
        expect(ranking.rows?.[0]?.username).toBe(name?.username);
      });

      it("brings the scores back when the event shows them again, and keeps them with no look stored", async () => {
        const event = await newEvent();
        await newPlayer(event, 910);
        for (const looks of [
          { ranking: { layout: "list", scores: "shown" } },
          { ranking: { layout: "podium" } },
          { quests: "grid" },
          {},
        ]) {
          await withLooks(event, looks);
          expect((await keysOfFirstRow(event)).keys, JSON.stringify(looks)).toEqual([
            "avatar",
            "frame",
            "place",
            "score",
            "username",
          ]);
        }
        await withLooks(event, { ranking: { layout: "list", scores: "rank_only" } });
        expect((await keysOfFirstRow(event)).keys).not.toContain("score");
        await owner("UPDATE event SET config = '{}'::jsonb WHERE id = $1", [event]);
        expect((await keysOfFirstRow(event)).keys).toContain("score");
      });

      it.each([
        ["a scores value it does not know", { ranking: { scores: "top3" } }],
        ["a scores value that is null", { ranking: { scores: null } }],
        ["a scores value of the wrong type", { ranking: { scores: true } }],
        ["a ranking entry that is a string", { ranking: "shown" }],
        ["a ranking entry that is null", { ranking: null }],
        ["a ranking entry that is a list", { ranking: [] }],
      ])("counts %s as places only, the side that gives nothing away", async (_label, looks) => {
        const event = await newEvent();
        await newPlayer(event, 910);
        await withLooks(event, looks);
        const hidden = await keysOfFirstRow(event);
        expect(hidden.keys).toEqual(["avatar", "frame", "place", "username"]);
        expect(hidden.body).not.toMatch(/910|score/);
      });

      it("still answers shut and empty as before, whatever the looks say", async () => {
        const event = await newEvent();
        const screen = await device(event);
        await withLooks(event, { ranking: { scores: "rank_only" } });
        expect(await read<Ranking>(screen, "screen_ranking")).toEqual(NO_ROWS);
        await newPlayer(event, 10);
        await setFeature(event, "ranking", false);
        expect(await read<Ranking>(screen, "screen_ranking")).toEqual({ shut: "ranking_off" });
      });
    });

    it("follows a score at once and never shows a banned, removed, excluded or unscored player", async () => {
      const event = await newEvent();
      const screen = await device(event);
      const a = await newPlayer(event, 50);
      const b = await newPlayer(event, 40);
      const banned = await newPlayer(event, 90);
      const removed = await newPlayer(event, 80);
      const account = await newPlayer(event, 70);
      const [member] = await owner<{ email: string }>(
        "SELECT email FROM staff_user WHERE id = $1",
        [await addMember(db.owner, ids.orgA, "editor")],
      );
      await newPlayer(event, 60, member?.email);
      await newPlayer(event, 0);
      await owner("UPDATE enrollment SET status = 'banned' WHERE id = $1", [banned.enrollment]);
      await owner("UPDATE enrollment SET status = 'removed' WHERE id = $1", [removed.enrollment]);
      await owner("UPDATE player SET status = 'banned' WHERE id = $1", [account.player]);
      const names = async () => usernames(await read<Ranking>(screen, "screen_ranking"));
      const nameOf = async (player: string) =>
        (
          await owner<{ username: string }>("SELECT username FROM player WHERE id = $1", [player])
        )[0]?.username;
      expect(await names()).toEqual([await nameOf(a.player), await nameOf(b.player)]);
      await award(event, b.enrollment, 100);
      expect(await names()).toEqual([await nameOf(b.player), await nameOf(a.player)]);
    });

    it("says how many quests were finished here in the last ten minutes, and nothing else about them", async () => {
      const event = await newEvent();
      const other = await newEvent();
      for (const minutes of [0, 5, 9.9, 10.1, 60]) {
        await finish(event, minutes);
      }
      await finish(other, 1);
      const ranking = await read<Ranking>(await device(event), "screen_ranking");
      expect(ranking.recent).toBe(3);
      expect(JSON.stringify(ranking)).not.toContain("Secret stop");
    });

    it("reads its own event only", async () => {
      const first = await newEvent();
      const second = await newEvent();
      await newPlayer(first, 10);
      await newPlayer(second, 500);
      const ranking = await read<Ranking>(await device(first), "screen_ranking");
      expect(ranking.rows).toHaveLength(1);
      expect((await read<Ranking>(await device(second), "screen_ranking")).rows?.[0]?.score).toBe(
        500,
      );
    });

    it("answers shut when the ranking or the add-on is off or the event is over, and is empty before any score", async () => {
      const event = await newEvent();
      const screen = await device(event);
      expect(await read<Ranking>(screen, "screen_ranking")).toEqual(NO_ROWS);
      await newPlayer(event, 10);
      await setFeature(event, "ranking", false);
      expect(await read<Ranking>(screen, "screen_ranking")).toEqual({ shut: "ranking_off" });
      await setFeature(event, "ranking", true);
      await owner("DELETE FROM event_entitlement WHERE event_id = $1", [event]);
      expect(await read<Ranking>(screen, "screen_ranking")).toEqual({ shut: "feature_off" });
      await owner(
        "INSERT INTO event_entitlement (event_id, organizer_id, feature) VALUES ($1, $2, 'bigScreen')",
        [event, ids.orgA],
      );
      await owner(
        "UPDATE event SET status = 'ended', starts_at = now() - interval '3 hours', ends_at = now() - interval '1 hour' WHERE id = $1",
        [event],
      );
      expect(await read<Ranking>(screen, "screen_ranking")).toEqual({ shut: "event_ended" });
    });
  });

  describe("the community scene (FR-633)", () => {
    it("shows the running goal's progress and milestones, and no reward or player", async () => {
      const event = await newEvent();
      const screen = await device(event);
      expect(await read<Community>(screen, "screen_community")).toEqual({ shut: null, goal: null });
      const running = await goal(event);
      const first = await step(event, running, 25, false);
      await step(event, running, 100, true);
      await owner(
        "INSERT INTO community_reach (step_id, event_id, reached_at, progress) VALUES ($1, $2, now(), 30)",
        [first, event],
      );
      const scene = await read<Community>(screen, "screen_community");
      expect(scene.goal).toEqual({
        title: { ar: null, en: "Light the tower" },
        measure: "points",
        target: 100,
        progress: 40,
        status: "running",
        endsAt: expect.any(String),
        steps: [
          { threshold: 25, isGoal: false, reached: true },
          { threshold: 100, isGoal: true, reached: false },
        ],
      });
      await owner("UPDATE community_goal SET progress = 100, status = 'reached' WHERE id = $1", [
        running,
      ]);
      expect((await read<Community>(screen, "screen_community")).goal).toMatchObject({
        status: "reached",
        progress: 100,
      });
    });

    it("keeps a finished goal for 30 minutes, hides one not yet settled, and obeys the switches", async () => {
      const event = await newEvent();
      const screen = await device(event);
      const finished = await goal(event, {
        status: "reached",
        progress: 100,
        finalAt: new Date(Date.now() - 31 * 60_000).toISOString(),
      });
      expect((await read<Community>(screen, "screen_community")).goal).toBeNull();
      await owner(
        "UPDATE community_goal SET final_at = now() - interval '5 minutes' WHERE id = $1",
        [finished],
      );
      expect((await read<Community>(screen, "screen_community")).goal).not.toBeNull();
      await owner("UPDATE community_goal SET settled_until = NULL WHERE id = $1", [finished]);
      expect((await read<Community>(screen, "screen_community")).goal).toBeNull();
      await owner("UPDATE community_goal SET settled_until = now() WHERE id = $1", [finished]);
      await setFeature(event, "community", false);
      expect((await read<Community>(screen, "screen_community")).goal).toBeNull();
    });

    it("never shows another event's goal", async () => {
      const mine = await newEvent();
      await goal(await newEvent());
      expect(await read<Community>(await device(mine), "screen_community")).toEqual({
        shut: null,
        goal: null,
      });
    });
  });

  describe("the poll scene (FR-634, FR-1613)", () => {
    it("applies the results policy: live, at close, never", async () => {
      const event = await newEvent();
      const screen = await device(event);
      const live = await poll(event, "after_vote");
      await vote(event, live, "a");
      await vote(event, live, "a");
      await vote(event, live, "c");
      expect(await pollOf(screen)).toEqual({
        title: { ar: null, en: "Pick one" },
        closesAt: expect.any(String),
        closed: false,
        voters: 3,
        options: [
          { text: text("Robots"), votes: 2 },
          { text: text("Space"), votes: 0 },
          { text: text("Oceans"), votes: 1 },
        ],
      });

      const later = await newEvent();
      const laterScreen = await device(later);
      const atClose = await poll(later, "at_close");
      await vote(later, atClose, "b");
      expect(await pollOf(laterScreen)).toMatchObject({ closed: false, voters: 1, options: null });
      await query(teamA(), "SELECT * FROM close_poll($1, $2, $3)", [later, atClose, randomUUID()]);
      expect(await pollOf(laterScreen)).toMatchObject({
        closed: true,
        voters: 1,
        options: [
          { text: text("Robots"), votes: 0 },
          { text: text("Space"), votes: 1 },
          { text: text("Oceans"), votes: 0 },
        ],
      });

      const never = await newEvent();
      const neverScreen = await device(never);
      const hidden = await poll(never, "never");
      await vote(never, hidden, "a");
      await vote(never, hidden, "b");
      expect(await pollOf(neverScreen)).toMatchObject({ voters: 2, options: null });
      await query(teamA(), "SELECT * FROM close_poll($1, $2, $3)", [never, hidden, randomUUID()]);
      expect(await pollOf(neverScreen)).toMatchObject({ closed: true, voters: 2, options: null });
    });

    it("keeps a closed poll for 15 minutes, prefers an open one, and then the newest", async () => {
      const event = await newEvent();
      const screen = await device(event);
      expect(await pollOf(screen)).toBeNull();
      const old = await poll(event, "after_vote");
      await move(old, 40, -20);
      expect(await pollOf(screen)).toBeNull();
      await move(old, 40, -10);
      expect(await pollOf(screen)).toMatchObject({ closed: true });
      const open = await poll(event, "after_vote");
      await owner("UPDATE quest SET title_en = 'Open one' WHERE id = $1", [open]);
      expect(await pollOf(screen)).toMatchObject({ title: { en: "Open one" }, closed: false });
      const newest = await poll(event, "after_vote");
      await owner("UPDATE quest SET title_en = 'Newest' WHERE id = $1", [newest]);
      await move(open, 3, 5);
      await move(newest, 1, 5);
      expect(await pollOf(screen)).toMatchObject({ title: { en: "Newest" } });
    });

    it("shows no poll that was not sent, that is not a live poll, or that not everyone may see", async () => {
      const event = await newEvent();
      const screen = await device(event);
      await poll(event, "after_vote", { sent: false });
      await poll(event, "after_vote", { live: false });
      await poll(event, "after_vote", { category: await category(event, { hidden: true }) });
      await poll(event, "after_vote", {
        category: await category(event, { audience_kind: "tag", audience_values: ["vip"] }),
      });
      expect(await pollOf(screen)).toBeNull();
      const visible = await poll(event, "after_vote");
      expect(visible).not.toBe("");
      expect(await pollOf(screen)).not.toBeNull();
    });

    it("shows no poll that a community goal still holds shut", async () => {
      const event = await newEvent();
      const screen = await device(event);
      const held = await poll(event, "after_vote");
      const [goalRow] = await owner<{ id: string }>(
        `INSERT INTO community_goal (organizer_id, event_id, title_en, measure, target, starts_at, ends_at, status)
         VALUES ($1, $2, 'Unlock', 'points', 100, now() + interval '1 hour', now() + interval '2 hours', 'scheduled')
         RETURNING id`,
        [ids.orgA, event],
      );
      await owner(
        `INSERT INTO community_step (event_id, goal_id, threshold, is_goal, reward, unlock_quest_id)
         VALUES ($1, $2, 100, true, 'unlock', $3)`,
        [event, goalRow?.id, held],
      );
      expect(await pollOf(screen)).toBeNull();
    });

    it("answers empty while polls are off, and shut without the add-on", async () => {
      const event = await newEvent();
      const screen = await device(event);
      await poll(event, "after_vote");
      expect(await pollOf(screen)).not.toBeNull();
      await setFeature(event, "polls", false);
      expect(await read<PollScene>(screen, "screen_poll")).toEqual({ shut: null, poll: null });
      const bare = await newEvent({ addon: false });
      expect(await read<PollScene>(await device(bare), "screen_poll")).toEqual({
        shut: "feature_off",
      });
    });
  });

  describe("how to join (ADR-855)", () => {
    it("answers the code while the event is scheduled or live, a full one included", async () => {
      const event = await newEvent();
      const screen = await device(event);
      const open = { shut: null, code: await codeOf(event) };
      expect(await joinScene(screen)).toEqual(open);
      await setStatus(event, "scheduled");
      expect(await joinScene(screen)).toEqual(open);
      await newPlayer(event);
      await owner(
        "UPDATE event SET player_limit = 1, player_limit_mode = 'hard', access = 'private' WHERE id = $1",
        [event],
      );
      expect(await joinScene(screen)).toEqual(open);
      // The QR holds the code also where typing it is refused; the page prints it only when the state has it.
      await owner("UPDATE event SET join_methods = '{link}' WHERE id = $1", [event]);
      expect(await joinScene(screen)).toEqual(open);
    });

    it("says why it shows no code", async () => {
      const event = await newEvent();
      const screen = await device(event);
      await setStatus(event, "draft");
      expect(await joinScene(screen)).toEqual(notJoinable("not_open"));
      await setStatus(event, "ended");
      expect(await joinScene(screen)).toEqual(notJoinable("event_ended"));
      await setStatus(event, "live");
      await owner("UPDATE event SET join_methods = '{code}' WHERE id = $1", [event]);
      expect(await joinScene(screen)).toEqual(notJoinable("join_off"));
      await owner("DELETE FROM event_entitlement WHERE event_id = $1", [event]);
      expect(await joinScene(screen)).toEqual(notJoinable("feature_off"));
    });
  });

  describe("the sponsors (ADR-855)", () => {
    it("answers each name and tier, the highest first, with its logo's key and no id", async () => {
      const event = await newEvent();
      const other = await newEvent();
      const screen = await device(event);
      expect(await sponsorsScene(screen)).toEqual({ shut: null, sponsors: [] });
      const logo = await image(event);
      await sponsor(event, { name_ar: "مقهى", tier: "partner" });
      await sponsor(event, { name_ar: "بنك", name_en: "Bank", tier: "platinum", logo: logo.id });
      await sponsor(event, {
        name_en: "Air",
        tier: "gold",
        logo: (await image(event, "reserved")).id,
      });
      await sponsor(other, { name_en: "Elsewhere", tier: "platinum" });
      const scene = await sponsorsScene(screen);
      expect(scene).toEqual({
        shut: null,
        sponsors: [
          { name: { ar: "بنك", en: "Bank" }, tier: "platinum", key: logo.key },
          { name: { ar: "Air", en: "Air" }, tier: "gold", key: null },
          { name: { ar: "مقهى", en: "مقهى" }, tier: "partner", key: null },
        ],
      });
    });

    it("is shut when the event is over or the add-on is off", async () => {
      const event = await newEvent();
      const screen = await device(event);
      await sponsor(event, { name_en: "Bank" });
      await setStatus(event, "ended");
      expect(await sponsorsScene(screen)).toEqual({ shut: "event_ended" });
      await setStatus(event, "live");
      await owner("DELETE FROM event_entitlement WHERE event_id = $1", [event]);
      expect(await sponsorsScene(screen)).toEqual({ shut: "feature_off" });
    });
  });

  describe("who may read a scene", () => {
    it.each(DOORS)(
      "%s refuses a station, a revoked device, an unknown one and a request with no device",
      async (fn) => {
        const event = await newEvent();
        const [quest] = await owner<{ id: string }>(
          `INSERT INTO quest (event_id, category_id, type, title_en, points, verification)
           SELECT $1, c.id, 'scan_qr', 'Gate', 10, ARRAY['screen_qr', 'kiosk'] FROM category c
           WHERE c.event_id = $1 LIMIT 1 RETURNING id`,
          [event],
        );
        const station = await device(event, "station", quest?.id ?? null);
        expect(await refusal(read(station, fn))).toBe("DV401");
        const screen = await device(event);
        await query(teamA(), "SELECT revoke_device($1, $2, $3)", [event, screen, randomUUID()]);
        expect(await refusal(read(screen, fn))).toBe("DV401");
        expect(await refusal(query({}, `SELECT ${fn}()`))).toBe("DV401");
        expect(await refusal(read(randomUUID(), fn))).toBe("DV401");
      },
    );

    it("lets a team member, a player or an unactivated device read nothing through the screen doors", async () => {
      const event = await newEvent();
      const pending = await openRequest("screen");
      const [claimed] = await query<{ id: string }>(
        teamA(),
        "SELECT team_claim_device($1, $2, 'screen', NULL, 'Not yet', $3) AS id",
        [pending.code, event, randomUUID()],
      );
      for (const fn of DOORS) {
        expect(await refusal(read(claimed?.id ?? "", fn))).toBe("DV401");
        expect(await refusal(query(teamA(), `SELECT ${fn}()`))).toBe("DV401");
        expect(await refusal(query(as(ids.playerA), `SELECT ${fn}()`))).toBe("DV401");
      }
    });
  });
});
