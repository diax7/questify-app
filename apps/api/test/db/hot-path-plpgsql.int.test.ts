import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  TEST_DATABASE_URL,
  createTestDatabase,
  seedTwoTenants,
  type TestDatabase,
} from "#test/support/test-db";

/**
 * T-804a part A (ADR-670, migration 0148): the completion path's LANGUAGE sql functions became plpgsql. The fixture
 * holds each function's attributes and CREATE statement as migration 0147 left them (taken from pg_get_functiondef).
 * plpgsql checks a body only when it runs, so every rewritten function is called here, and each answer is compared
 * with the old SQL body's on the same arguments (the old bodies are put back inside a transaction that is rolled back).
 *
 * Migration 0206 did the same for the ten functions behind the event card and the join (ADR-852).
 */
type Original = Readonly<{
  name: string;
  args: string;
  owner: string;
  acl: string | null;
  securityDefiner: boolean;
  config: string[] | null;
  volatility: string;
  strict: boolean;
  parallel: string;
  returns: string;
  returnsSet: boolean;
  cost: number;
  rows: number;
  leakproof: boolean;
  definition: string;
}>;

/** The column migration 0272 put after the entry's others: whether the event shows its ranking. */
const withShown = (original: Original): Original => {
  if (original.name !== "ranking_entry_of") {
    return original;
  }
  const [columns, wider] = ["ranked boolean)", "ranked boolean, shown boolean)"];
  const shown =
    "feature_enabled((SELECT v FROM event v WHERE v.id = e.event_id), 'ranking') FROM quest_completion c";
  return {
    ...original,
    returns: original.returns.replace(columns, wider),
    definition: original.definition
      .replace(columns, wider)
      .replace(/\s+FROM quest_completion c/, `, ${shown}`),
  };
};
const ORIGINALS: readonly Original[] = (
  JSON.parse(
    readFileSync(join(import.meta.dirname, "hot-path-plpgsql.fixture.json"), "utf8"),
  ) as Original[]
).map(withShown);
/**
 * Every LANGUAGE sql function that is SECURITY DEFINER or has a SET clause at migration 0149 (so it is planned on every
 * call): a new one is written in plpgsql (docs/rules.md, ADR-670); one converted later leaves this list.
 */
const SQL_WITH_SETTINGS: readonly string[] = JSON.parse(
  readFileSync(join(import.meta.dirname, "sql-settings-allowlist.json"), "utf8"),
) as string[];
const NAMES = ORIGINALS.map((original) => original.name);
/**
 * The body an answer is compared with: as 0147 left it, with the one meant change since. Migration 0168 made `own_level`
 * skip a level filed on a scan's entry later (T-709d), which is what this test's `levels_reach` call does.
 */
const comparedBody = (original: Original): string =>
  original.name === "own_level"
    ? original.definition.replace(
        "AND l.kind = 'quest') up ON true",
        "AND l.kind = 'quest' AND r.reached_at = e.created_at) up ON true",
      )
    : original.definition;
/**
 * SQL functions on the path with no SET clause, so they are inlined (migration 0148), and whether each has a standard
 * body. The ones that take a table's row have a text body (migration 0209, ADR-861).
 */
const STANDARD_BODY: Readonly<Record<string, boolean>> = {
  event_clock: false,
  event_day: false,
  event_day_start: false,
  event_multi_day: false,
  questify_day: true,
  questify_month: true,
  streak_day_closed: false,
};
const INLINED = Object.keys(STANDARD_BODY);

const ATTRIBUTES = `
  SELECT p.proname AS name, pg_get_function_identity_arguments(p.oid) AS args,
         pg_get_userbyid(p.proowner) AS owner, p.proacl::text AS acl, p.prosecdef AS "securityDefiner",
         p.proconfig AS config, p.provolatile AS volatility, p.proisstrict AS strict, p.proparallel AS parallel,
         pg_get_function_result(p.oid) AS returns, p.proretset AS "returnsSet", p.procost::float AS cost,
         p.prorows::float AS rows, p.proleakproof AS leakproof, l.lanname AS language
  FROM pg_proc p JOIN pg_language l ON l.oid = p.prolang
  WHERE p.pronamespace = 'public'::regnamespace AND p.proname = ANY($1) ORDER BY p.proname`;

type Ids = Readonly<{
  org: string;
  event: string;
  /** Another organizer's event, with none of what `event` has at its door. */
  privateEvent: string;
  player: string;
  enrollment: string;
  quest: string;
  category: string;
  completion: string;
  xpEntry: string;
}>;
type Call = Readonly<{ name: string; sql: string; params: (ids: Ids) => unknown[] }>;

const QUEST = "(SELECT q FROM quest q WHERE q.id = $1)";
const MEMBER = "(SELECT n FROM enrollment n WHERE n.id = $2)";
const EVENT = "(SELECT e FROM event e WHERE e.id = $1)";
const CODE = "(SELECT e.join_code FROM event e WHERE e.id = $1)";
const AT = "'2026-11-04 12:00+03'::timestamptz";
const scalar = (name: string, args: string, params: Call["params"] = () => []): Call => ({
  name,
  sql: `SELECT ${name}(${args}) AS v`,
  params,
});
const setOf = (name: string, args: string, params: Call["params"] = () => []): Call => ({
  name,
  sql: `SELECT * FROM ${name}(${args})`,
  params,
});
/** A composite as text: NULL when there is no row, `(,,)` for a row of NULLs, so the two cannot be confused. */
const composite = (name: string, args: string, params: Call["params"]): Call => ({
  name,
  sql: `SELECT ${name}(${args})::text AS v`,
  params,
});

const CALLS: readonly Call[] = [
  composite("boost_in_force", `$1, ${MEMBER}, ${AT}`, (i) => [i.category, i.enrollment]),
  composite("boost_in_force", `$1, ${MEMBER}, ${AT}`, (i) => [randomUUID(), i.enrollment]),
  scalar("category_community_lock", "$1", (i) => [i.category]),
  scalar("category_lock", `${QUEST}, $2`, (i) => [i.quest, i.enrollment]),
  scalar(
    "category_period_start",
    "(SELECT g FROM category g WHERE g.id = $1), (SELECT e FROM event e WHERE e.id = $2)",
    (i) => [i.category, i.event],
  ),
  scalar("completion_boost", "$1", (i) => [i.completion]),
  scalar("completion_boost", "-1"),
  scalar("daily_streak_on", ""),
  scalar("erased_marked", "$1, $2, 'banned'", (i) => [i.player, i.event]),
  scalar("erased_marked", "$1, NULL, 'banned'", (i) => [i.player]),
  scalar("event_join_fields_json", "$1", (i) => [i.event]),
  scalar("event_join_fields_json", "$1", (i) => [i.privateEvent]),
  scalar("event_name_notice", EVENT, (i) => [i.event]),
  scalar("event_name_notice", EVENT, (i) => [i.privateEvent]),
  scalar("event_suspended", "$1", (i) => [i.event]),
  scalar("excluded_from_event", "$1, $2", (i) => [i.event, i.player]),
  scalar("feature_enabled", `${EVENT}, 'cheers'`, (i) => [i.event]),
  scalar("feature_enabled", `${EVENT}, 'cheers'`, (i) => [i.privateEvent]),
  scalar("feature_enabled", `${EVENT}, 'maps'`, (i) => [i.event]),
  setOf("flag_tuning", ""),
  composite("flag_tuning", "", () => []),
  scalar("is_review_demo_player", "$1", (i) => [i.player]),
  setOf("legal_in_force_rows", ""),
  scalar("legal_version_key", "'1.2'"),
  scalar("legal_version_key", "'3'"),
  setOf("level_title_of", "1::smallint"),
  setOf("level_title_of", "40::smallint"),
  scalar("levels_reach", "$1, $2, 0", (i) => [i.player, i.xpEntry]),
  scalar("levels_reach", "$1, $2, 100000000", (i) => [i.player, i.xpEntry]),
  setOf("organizer_team_players", "$1", (i) => [i.org]),
  setOf("own_bonus", "$1", (i) => [i.completion]),
  setOf("own_first_bonus", "$1", (i) => [i.completion]),
  setOf("own_level", "$1", (i) => [i.completion]),
  setOf("own_level", "-1"),
  setOf("own_quest_item", "$1", (i) => [i.completion]),
  setOf("own_streak_bonus", "$1", (i) => [i.completion]),
  scalar("period_count", `$2, ${QUEST}`, (i) => [i.quest, i.enrollment]),
  scalar("platform_feature_on", "$1, 'cheers'", (i) => [i.org]),
  scalar("platform_feature_on", "$1, 'community'", (i) => [i.org]),
  scalar("platform_feature_on", "NULL, 'shop'"),
  scalar("platform_tuning_int", "'flagBurstCount', 10, 3, 100"),
  scalar("platform_tuning_int", "'none', 7, 1, 9"),
  scalar("play_phase", `(SELECT e FROM event e WHERE e.id = $1), ${MEMBER}`, (i) => [
    i.event,
    i.enrollment,
  ]),
  scalar("player_invited", "$1, $2", (i) => [i.event, i.player]),
  scalar("player_invited", "$1, $2", (i) => [i.privateEvent, i.player]),
  scalar("player_legal_held", "$1", (i) => [i.player]),
  scalar("player_session_owner", "sha256('parity-access')"),
  scalar("player_session_owner", "sha256('no-such-token')"),
  setOf("public_event", CODE, (i) => [i.event]),
  setOf("public_event", "'none'"),
  setOf("public_event_join_rules", CODE, (i) => [i.event]),
  setOf("public_event_join_rules", "'none'"),
  scalar("public_event_rules", CODE, (i) => [i.event]),
  scalar("public_event_rules", "'none'"),
  composite("quest_boost", `${QUEST}, ${MEMBER}, ${AT}`, (i) => [i.quest, i.enrollment]),
  scalar("quest_community_lock", QUEST, (i) => [i.quest]),
  scalar("quest_xp", ""),
  setOf("ranking_day_entry_of", "$1", (i) => [i.completion]),
  scalar("ranking_eligible", "(SELECT n FROM enrollment n WHERE n.id = $1)", (i) => [i.enrollment]),
  setOf("ranking_entry_of", "$1", (i) => [i.completion]),
  setOf("ranking_entry_of", "-1"),
  scalar("reviewer_paid", "'submission', 'sub:1'"),
  scalar("reviewer_paid", "'qr', 'qr:1'"),
  scalar("rules_of", EVENT, (i) => [i.event]),
  scalar("rules_of", EVENT, (i) => [i.privateEvent]),
  scalar("system_paid", "'quiz', 'quiz:1'"),
  scalar("xp_level_of", "0"),
  scalar("xp_level_of", "100000000"),
  scalar("xp_month_of", "$1", (i) => [i.xpEntry]),
  scalar("xp_month_of", "-1"),
];

/** What the event's card shows and its join asks: prizes, rules, two questions, a guest, a ban kept, a feature off. */
async function seedDoor(
  owner: Client,
  { orgA, eventA, playerA }: Readonly<{ orgA: string; eventA: string; playerA: string }>,
): Promise<void> {
  const q = (sql: string, values: unknown[]) => owner.query(sql, values);
  await q(
    `UPDATE event SET rank_prizes = true, rules_en = 'Be kind', name_display = 'full_name', name_audience = 'everyone',
                      config = config || '{"features": {"maps": false}}'
     WHERE id = $1`,
    [eventA],
  );
  await q(
    `INSERT INTO rank_prize (organizer_id, event_id, rank_from, rank_to, kind, name_en)
     VALUES ($1, $2, 2, 3, 'item', 'Cap'), ($1, $2, 1, 1, 'experience', 'Flight')`,
    [orgA, eventA],
  );
  await q(
    `INSERT INTO event_join_field (organizer_id, event_id, kind, label_en, position)
     VALUES ($1, $2, 'custom', 'Team', 1), ($1, $2, 'company', NULL, 0)`,
    [orgA, eventA],
  );
  await q(
    `INSERT INTO event_guest (organizer_id, event_id, kind, value)
     SELECT $1, $2, 'email', pc.email FROM player_contact pc WHERE pc.player_id = $3`,
    [orgA, eventA, playerA],
  );
  await q(
    "INSERT INTO organizer_feature_override (organizer_id, feature, enabled) VALUES ($1, 'cheers', false)",
    [orgA],
  );
  await q(
    "INSERT INTO player_fingerprint (player_id, fingerprint) VALUES ($1, sha256('parity-finger'))",
    [playerA],
  );
  await q(
    "INSERT INTO erased_mark (fingerprint, event_id, kind) VALUES (sha256('parity-finger'), $1, 'banned')",
    [eventA],
  );
}

async function seed(owner: Client): Promise<Ids> {
  const tenants = await seedTwoTenants(owner);
  await seedDoor(owner, tenants);
  const one = async (sql: string, values: unknown[] = []): Promise<string> =>
    String((await owner.query<{ id: string }>(sql, values)).rows[0]?.id ?? "");
  // A multi-day event with a category bonus and its item, a quest item, a first-N bonus slot and a streak on day 2, so
  // the set-returning parts compare rows, not empty sets (T-804a review).
  await owner.query(
    "UPDATE event SET starts_at = now() - interval '2 days', ends_at = now() + interval '3 days' WHERE id = $1",
    [tenants.eventA],
  );
  const itemOf = (name: string) =>
    one(
      `INSERT INTO quest_item (organizer_id, event_id, name_ar, name_en, stock_total)
       VALUES ($1, $2, $3, $3, 1) RETURNING id`,
      [tenants.orgA, tenants.eventA, name],
    );
  const other = await one(
    `INSERT INTO quest (event_id, category_id, type, title_en, points, repeat_cap, type_config, visible)
     SELECT $1, id, 'scan_qr', 'Seed', 1, 100, '{}', false FROM category WHERE event_id = $1 LIMIT 1 RETURNING id`,
    [tenants.eventA],
  );
  const category = await one(
    `INSERT INTO category (event_id, name_ar, name_en, completion_bonus, item_id)
     VALUES ($1, 'تطابق', 'Parity', 20, $2) RETURNING id`,
    [tenants.eventA, await itemOf("Mug")],
  );
  const quest = await one(
    `INSERT INTO quest (event_id, category_id, type, title_en, points, type_config, item_id)
     VALUES ($1, $2, 'scan_qr', 'Parity quest', 50, '{}', $3) RETURNING id`,
    [tenants.eventA, category, await itemOf("Cap")],
  );
  await owner.query(
    `INSERT INTO quest_first_bonus (quest_id, organizer_id, event_id, points, slots) VALUES ($1, $2, $3, 5, 1);
     INSERT INTO quest_bonus_slot (quest_id, place, organizer_id, event_id) VALUES ($1, 1, $2, $3);
     INSERT INTO event_streak (event_id, organizer_id, enabled, bonus_points) VALUES ($3, $2, true, 4)`
      .replaceAll("$1", `'${quest}'`)
      .replaceAll("$2", `'${tenants.orgA}'`)
      .replaceAll("$3", `'${tenants.eventA}'`),
  );
  await owner.query(
    `WITH n AS (SELECT id FROM enrollment WHERE player_id = $4 AND event_id = $2),
     c AS (
       INSERT INTO quest_completion (organizer_id, event_id, enrollment_id, quest_id, occurrence, method,
                                     idempotency_key)
       SELECT $1, $2, n.id, $3, 1, 'qr', gen_random_uuid()::text FROM n RETURNING id, enrollment_id
     )
     INSERT INTO event_streak_day (enrollment_id, day, organizer_id, event_id, days, completion_id)
     SELECT c.enrollment_id, event_day(now(), e) - 1, $1, $2, 1, c.id FROM c, event e WHERE e.id = $2`,
    [tenants.orgA, tenants.eventA, other, tenants.playerA],
  );
  await owner.query(
    `INSERT INTO boost (organizer_id, event_id, category_id, starts_at, ends_at)
     VALUES ($1, $2, $3, '2026-11-04 11:00+03', '2026-11-04 13:00+03')`,
    [tenants.orgA, tenants.eventA, category],
  );
  await owner.query(
    "SELECT issue_player_tokens($1, sha256('parity-access'), sha256('parity-refresh'), gen_random_uuid())",
    [tenants.playerA],
  );
  await owner.query("BEGIN");
  await owner.query("SELECT set_config('app.player_id', $1, true)", [tenants.playerA]);
  const completion = await one(
    "SELECT completion_id AS id FROM complete_quest($1, 'qr', 1, NULL, $2, NULL)",
    [quest, randomUUID()],
  );
  await owner.query("COMMIT");
  return {
    org: tenants.orgA,
    event: tenants.eventA,
    privateEvent: tenants.eventB,
    player: tenants.playerA,
    enrollment: await one("SELECT id FROM enrollment WHERE player_id = $1", [tenants.playerA]),
    quest,
    category,
    completion,
    xpEntry: await one("SELECT max(id) AS id FROM xp_entry WHERE player_id = $1", [
      tenants.playerA,
    ]),
  };
}

/** Runs every call as the seeded player in one transaction that is rolled back; also how often each function ran. */
async function answers(
  owner: Client,
  ids: Ids,
  restoreOld: boolean,
): Promise<{ answers: unknown[]; ran: Record<string, number> }> {
  await owner.query("BEGIN");
  try {
    if (restoreOld) {
      await owner.query(ORIGINALS.map(comparedBody).join(";\n"));
    }
    await owner.query("SELECT set_config('app.player_id', $1, true)", [ids.player]);
    const found: unknown[] = [];
    for (const call of CALLS) {
      found.push((await owner.query(call.sql, call.params(ids))).rows);
    }
    const { rows: ran } = await owner.query<{ name: string; calls: number }>(
      `SELECT p.proname AS name, coalesce(pg_stat_get_xact_function_calls(p.oid), 0)::int AS calls
       FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = ANY($1)`,
      [NAMES],
    );
    return { answers: found, ran: Object.fromEntries(ran.map((row) => [row.name, row.calls])) };
  } finally {
    await owner.query("ROLLBACK");
  }
}

describe.skipIf(TEST_DATABASE_URL === undefined)("hot path in plpgsql (T-804a, ADR-670)", () => {
  let db: TestDatabase;
  let ids: Ids;

  beforeAll(async () => {
    db = await createTestDatabase();
    await db.owner.query("SET track_functions = 'all'");
    ids = await seed(db.owner);
  });

  afterAll(async () => {
    await db.close();
  });

  it("keeps every attribute migration 0147 gave each function, and runs it as plpgsql", async () => {
    const { rows: now } = await db.owner.query<Record<string, unknown>>(ATTRIBUTES, [NAMES]);
    expect(now.map((row) => row["language"])).toEqual(NAMES.map(() => "plpgsql"));
    const withoutLanguage = now.map(({ language: _language, ...rest }) => rest);
    expect(withoutLanguage).toEqual(ORIGINALS.map(({ definition: _definition, ...rest }) => rest));
  });

  it("keeps the inlined functions in SQL with no setting, so the planner inlines them", async () => {
    const { rows: kept } = await db.owner.query<Record<string, unknown>>(
      `SELECT p.proname AS name, p.prosqlbody IS NOT NULL AS atomic, l.lanname AS language,
              p.prosecdef AS definer, p.proconfig AS config
       FROM pg_proc p JOIN pg_language l ON l.oid = p.prolang
       WHERE p.pronamespace = 'public'::regnamespace AND p.proname = ANY($1) ORDER BY p.proname`,
      [INLINED],
    );
    expect(kept).toEqual(
      INLINED.map((name) => ({
        name,
        atomic: STANDARD_BODY[name],
        language: "sql",
        definer: false,
        config: null,
      })),
    );
    const { rows: plan } = await db.owner.query<{ "QUERY PLAN": string }>(
      `EXPLAIN (VERBOSE, COSTS OFF)
       SELECT event_day(event_clock(e), e), event_multi_day(e), event_day_start(e, current_date), questify_month(now()),
              streak_day_closed(s, current_date)
       FROM event e CROSS JOIN event_streak s`,
    );
    const output = plan.map((row) => row["QUERY PLAN"]).join(" ");
    expect(output).toContain("make_interval");
    for (const name of INLINED) {
      expect(output).not.toContain(`${name}(`);
    }
  });

  it("calls every rewritten function directly, and each answers as the old SQL body did", async () => {
    expect([...new Set(CALLS.map((call) => call.name))].toSorted()).toEqual(NAMES);
    const plpgsql = await answers(db.owner, ids, false);
    const sql = await answers(db.owner, ids, true);
    expect(Object.entries(plpgsql.ran).filter(([, calls]) => calls === 0)).toEqual([]);
    expect(plpgsql.answers).toEqual(sql.answers);
  });

  it("answers NULL, not a row of NULLs, when no boost is in force", async () => {
    const { rows: found } = await db.owner.query<{ none: boolean }>(
      `SELECT boost_in_force($1, NULL::enrollment, now()) IS NULL
              AND (boost_in_force($1, NULL::enrollment, now()))::text IS NULL AS none`,
      [randomUUID()],
    );
    expect(found[0]?.none).toBe(true);
  });

  it("answers the completion's own parts with real values, so the comparison is not of empty sets", async () => {
    const plpgsql = await answers(db.owner, ids, false);
    const byName = (name: string) => plpgsql.answers[CALLS.findIndex((call) => call.name === name)];
    expect(byName("ranking_entry_of")).toEqual([
      // The quest 50, the category bonus 20, the first-N bonus 5 and the streak bonus 4.
      expect.objectContaining({ enrollment_id: ids.enrollment, score: "79" }),
    ]);
    expect(byName("own_level")).toHaveLength(1);
    expect(byName("player_session_owner")).toEqual([{ v: ids.player }]);
    for (const name of [
      "own_bonus",
      "own_first_bonus",
      "own_quest_item",
      "own_streak_bonus",
      "ranking_day_entry_of",
    ]) {
      expect(byName(name), name).toHaveLength(1);
    }
    expect(byName("own_first_bonus")).toEqual([expect.objectContaining({ place: 1 })]);
  });

  it("answers the door's functions with real values too (migration 0206)", async () => {
    const plpgsql = await answers(db.owner, ids, false);
    const byName = (name: string) =>
      CALLS.flatMap((call, at) => (call.name === name ? [plpgsql.answers[at]] : []));
    const values = (name: string) => byName(name).map((rows) => (rows as { v: unknown }[])[0]?.v);
    expect(values("erased_marked")).toEqual([true, false]);
    expect(values("event_name_notice")).toEqual(["everyone", null]);
    expect(values("feature_enabled")).toEqual([false, true, false]);
    expect(values("platform_feature_on")).toEqual([false, true, true]);
    expect(values("player_invited")).toEqual([true, false]);
    expect(values("event_join_fields_json")).toEqual([
      [
        expect.objectContaining({ kind: "company" }),
        expect.objectContaining({ kind: "custom", labelEn: "Team" }),
      ],
      [],
    ]);
    const rules = expect.objectContaining({
      rulesEn: "Be kind",
      prizes: [
        expect.objectContaining({ nameEn: "Flight" }),
        expect.objectContaining({ nameEn: "Cap" }),
      ],
    });
    expect(values("rules_of")).toEqual([
      rules,
      expect.objectContaining({ rulesEn: null, prizes: [] }),
    ]);
    expect(values("public_event_rules")).toEqual([rules, null]);
    expect(byName("public_event")).toEqual([
      [expect.objectContaining({ id: ids.event, status_now: "live" })],
      [],
    ]);
    expect(byName("public_event_join_rules")).toEqual([
      [expect.objectContaining({ name_display: "full_name", fields: expect.any(Array) })],
      [],
    ]);
  });

  it("lets no new LANGUAGE sql function be SECURITY DEFINER or carry a SET clause (ADR-670)", async () => {
    const { rows } = await db.owner.query<{ name: string }>(
      `SELECT p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' AS name
       FROM pg_proc p JOIN pg_language l ON l.oid = p.prolang
       WHERE p.pronamespace = 'public'::regnamespace AND l.lanname = 'sql'
         AND (p.prosecdef OR p.proconfig IS NOT NULL)
       ORDER BY 1`,
    );
    const found = rows.map((row) => row.name);
    expect(found.filter((name) => !SQL_WITH_SETTINGS.includes(name))).toEqual([]);
    expect(SQL_WITH_SETTINGS.filter((name) => !found.includes(name))).toEqual([]);
  });
});
