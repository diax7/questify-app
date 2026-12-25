import { randomUUID } from "node:crypto";
import { cp, mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Pool, type Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withRequestContext } from "#src/db/context";
import { closeDueRounds } from "#src/plays/games";
import { finishDueQuizzes } from "#src/plays/quizzes";
import {
  TEST_DATABASE_URL,
  addMember,
  connectAsOwner,
  createTestDatabase,
  seedTwoTenants,
  type TestDatabase,
} from "#test/support/test-db";

const migrations = join(import.meta.dirname, "../../migrations");
const FILE = "0204_quiz_and_round_sweep.sql";
const QUIZ = {
  timerSeconds: 30,
  questions: ["q1", "q2"].map((id) => ({
    id,
    text: { en: id },
    choices: [
      { id: "r", text: { en: "Right" } },
      { id: "w", text: { en: "Wrong" } },
    ],
    right: "r",
  })),
};
const GAME = { game: "memory_match", level: "easy", attempts: 1, cooldownMinutes: null };

/**
 * What 0204 does to a database where the sweeps before it already voided quizzes and lost bonuses (ADR-849): the
 * old functions themselves make those rows here, at 0203, before the file runs.
 */
describe.skipIf(TEST_DATABASE_URL === undefined)("0204 on what the old sweeps lost", () => {
  let directory = "";
  let db: TestDatabase;
  let other: Client;
  let pool: Pool;
  let ids: Awaited<ReturnType<typeof seedTwoTenants>>;
  let counter = 0;

  const owner = async <T extends Record<string, unknown>>(sql: string, values: unknown[] = []) =>
    (await db.owner.query<T>(sql, values)).rows;
  const one = async (sql: string, values: unknown[] = []) =>
    (await owner<{ id: string }>(sql, values))[0]?.id ?? "";
  const system = async (sql: string) =>
    withRequestContext(db.app, {}, async () => (await db.app.query<{ o: string }>(sql)).rows[0]?.o);

  const newEvent = async () => {
    counter += 1;
    return one(
      `INSERT INTO event (organizer_id, join_code, name_en, status, starts_at, ends_at)
       VALUES ($1, $2, 'Upgrade', 'live', now() - interval '1 hour', now() + interval '1 day') RETURNING id`,
      [ids.orgA, `UPGR${counter}`],
    );
  };
  const newQuest = async (event: string, type: "quiz" | "game", config: object, bonus = 0) =>
    one(
      `INSERT INTO quest (event_id, category_id, type, title_en, points, type_config)
       VALUES ($1, $2, $3, 'Play', 10, $4) RETURNING id`,
      [
        event,
        await one(
          "INSERT INTO category (event_id, name_en, completion_bonus) VALUES ($1, 'General', $2) RETURNING id",
          [event, bonus],
        ),
        type,
        JSON.stringify(config),
      ],
    );
  const newMember = async (event: string) => {
    counter += 1;
    const player = await one("INSERT INTO player (username) VALUES ($1) RETURNING id", [
      `upgrade_player_${counter}`,
    ]);
    const enrollment = await one(
      `INSERT INTO enrollment (organizer_id, event_id, player_id, joined_via) VALUES ($1, $2, $3, 'code') RETURNING id`,
      [ids.orgA, event, player],
    );
    return { player, enrollment };
  };
  const asPlayer = (player: string, sql: string, values: unknown[]) =>
    withRequestContext(db.app, { playerId: player }, () => db.app.query(sql, values));
  /** A member's quiz with one right answer, left there; `served` also puts the last question on their screen. */
  const leftQuiz = async (event: string, quest: string, served = false) => {
    const who = await newMember(event);
    await asPlayer(who.player, "SELECT quiz_start($1)", [quest]);
    await asPlayer(who.player, "SELECT quiz_next($1)", [quest]);
    await asPlayer(who.player, "SELECT quiz_answer($1, 'q1', 'r')", [quest]);
    if (served) {
      await asPlayer(who.player, "SELECT quiz_next($1)", [quest]);
    }
    return who;
  };
  const leftRound = async (event: string, quest: string) => {
    const who = await newMember(event);
    await asPlayer(who.player, "SELECT * FROM start_game_round($1, $2, NULL, 1)", [
      quest,
      randomUUID(),
    ]);
    await owner(
      `UPDATE game_round SET issued_at = now() - interval '20 minutes', deadline_at = now() - interval '1 second'
       WHERE enrollment_id = $1`,
      [who.enrollment],
    );
    return who;
  };
  const closeQuest = (quest: string) =>
    owner("UPDATE quest SET closes_at = now() - interval '1 second' WHERE id = $1", [quest]);
  /** Runs `work` while another connection holds the event's ranking mark, so the sweep's wait for it runs out. */
  const whileHeld = async (event: string, work: () => Promise<void>) => {
    await db.app.query("SET lock_timeout = 250");
    await other.query("BEGIN");
    await other.query(
      "INSERT INTO ranking_repair (event_id) VALUES ($1) ON CONFLICT (event_id) DO UPDATE SET marked_at = now()",
      [event],
    );
    await work();
    await other.query("ROLLBACK");
  };
  const quizOf = async (who: { enrollment: string }) =>
    (
      await owner<{ status: string; clock: number | null }>(
        `SELECT t.status, extract(epoch FROM t.due_at - s.served_at)::integer AS clock
         FROM quiz_attempt t LEFT JOIN quiz_answer s ON s.attempt_id = t.id AND s.position = t.question_count
         WHERE t.enrollment_id = $1`,
        [who.enrollment],
      )
    )[0];
  const statusOf = async (table: "quiz_attempt" | "game_round", who: { enrollment: string }) =>
    (
      await owner<{ status: string }>(
        `SELECT status FROM ${table} WHERE enrollment_id = $1 ORDER BY id`,
        [who.enrollment],
      )
    ).map((row) => row.status);
  const earned = async (who: { enrollment: string }) =>
    (
      await owner<{ kind: string; score_delta: string }>(
        "SELECT kind, score_delta FROM ledger_entry WHERE enrollment_id = $1 ORDER BY id",
        [who.enrollment],
      )
    ).map((entry) => `${entry.kind} ${entry.score_delta}`);
  const errorOf = async (action: string, table: string, who: { enrollment: string }) =>
    (
      await owner<{ error: string }>(
        `SELECT l.after ->> 'error' AS error FROM audit_log l JOIN ${table} t ON t.id::text = l.target_id
         WHERE l.action = $1 AND t.enrollment_id = $2`,
        [action, who.enrollment],
      )
    ).map((row) => row.error);
  const sweep = async (work: typeof finishDueQuizzes) => {
    const failures: unknown[] = [];
    await work(pool, { failed: (error) => failures.push(error), stopping: () => false });
    expect(failures).toEqual([]);
  };

  type Member = Awaited<ReturnType<typeof newMember>>;
  let made: Record<
    | "locked"
    | "suspended"
    | "broken"
    | "left"
    | "confirmed"
    | "playing"
    | "bonus"
    | "twice"
    | "again"
    | "awarded"
    | "given"
    | "before"
    | "bonusGiven"
    | "between",
    Member
  >;

  /** Runs the old sweeps over one quiz or round after the other, each lost in its own way. */
  async function losses() {
    const event = await newEvent();
    const quest = await newQuest(event, "quiz", QUIZ);
    const left = await leftQuiz(event, quest);
    await owner("UPDATE enrollment SET status = 'left' WHERE id = $1", [left.enrollment]);
    const locked = await leftQuiz(event, quest);
    await closeQuest(quest);
    await whileHeld(event, async () => {
      expect(await system("SELECT finish_one_due_quiz() AS o")).toBe("void");
    });

    const halted = await newEvent();
    const haltedQuest = await newQuest(halted, "quiz", QUIZ);
    const suspended = await leftQuiz(halted, haltedQuest);
    await closeQuest(haltedQuest);
    await owner(
      "UPDATE event SET suspended_at = now(), suspension_reason = 'checking a report' WHERE id = $1",
      [halted],
    );
    expect(await system("SELECT finish_one_due_quiz() AS o")).toBe("void");
    await owner("UPDATE event SET suspended_at = NULL, suspension_reason = NULL WHERE id = $1", [
      halted,
    ]);

    const brokenQuest = await newQuest(event, "quiz", QUIZ);
    const broken = await leftQuiz(event, brokenQuest);
    await closeQuest(brokenQuest);
    await owner(
      `CREATE FUNCTION test_refuse() RETURNS trigger LANGUAGE plpgsql AS $$
       BEGIN RAISE EXCEPTION 'refused' USING ERRCODE = 'check_violation'; END $$`,
    );
    await owner(
      "CREATE TRIGGER test_refuse BEFORE INSERT ON quest_completion FOR EACH ROW EXECUTE FUNCTION test_refuse()",
    );
    expect(await system("SELECT finish_one_due_quiz() AS o")).toBe("void");
    await owner("DROP TRIGGER test_refuse ON quest_completion");
    await owner("DROP FUNCTION test_refuse()");

    const over = await newEvent();
    const overQuest = await newQuest(over, "quiz", QUIZ);
    const confirmed = await leftQuiz(over, overQuest);
    await owner("UPDATE event SET status = 'ended', ends_at = now() WHERE id = $1", [over]);
    await whileHeld(over, async () => {
      expect(await system("SELECT finish_one_due_quiz() AS o")).toBe("void");
    });
    await owner("INSERT INTO event_result (event_id, organizer_id) VALUES ($1, $2)", [
      over,
      ids.orgA,
    ]);

    const playing = await leftQuiz(event, await newQuest(event, "quiz", QUIZ), true);

    const bonus = await leftRound(event, await newQuest(event, "game", GAME, 20));
    await whileHeld(event, async () => {
      expect(await system("SELECT close_one_due_round() AS o")).toBe("expired");
    });
    return {
      left,
      locked,
      suspended,
      broken,
      confirmed,
      playing,
      bonus,
      ...(await crafted(event)),
    };
  }

  /** Another round of a member's game, open or closed. */
  const copyRound = (who: Member, status: "open" | "expired") =>
    owner(
      `INSERT INTO game_round (organizer_id, event_id, enrollment_id, quest_id, game, level, seed, params, points,
                               issue_key, engine_version, status, deadline_at, finished_at)
       SELECT organizer_id, event_id, enrollment_id, quest_id, game, level, seed, params, points, $2, 1, $3,
              now() + interval '10 minutes', CASE WHEN $3 = 'expired' THEN now() END
       FROM game_round WHERE enrollment_id = $1`,
      [who.enrollment, randomUUID(), status],
    );
  const closeRounds = (who: Member) =>
    owner(
      "UPDATE game_round SET status = 'expired', finished_at = now() WHERE enrollment_id = $1",
      [who.enrollment],
    );
  /** The entry the old sweep wrote when a deadlock cost a member's closed rounds their look at the bonus. */
  const logLostBonus = (who: Member) =>
    owner(
      `INSERT INTO audit_log (actor_type, organizer_id, event_id, action, target_type, target_id, after)
       SELECT 'system', organizer_id, event_id, 'event.game_round_closed', 'game_round', id::text,
              '{"error": "40P01"}' FROM game_round WHERE enrollment_id = $1 AND status = 'expired'`,
      [who.enrollment],
    );

  /** Two rounds of one member that both lost their look at the bonus, and one whose member has a round open again. */
  async function crafted(event: string) {
    const twice = await leftRound(event, await newQuest(event, "game", GAME, 20));
    await closeRounds(twice);
    await copyRound(twice, "expired");
    await logLostBonus(twice);
    const again = await leftRound(event, await newQuest(event, "game", GAME, 20));
    await closeRounds(again);
    await logLostBonus(again);
    await copyRound(again, "open");
    return { twice, again };
  }

  /** What the old sweeps lost and the team then gave by hand, the quest itself or an amount, and an amount from before. */
  async function madeGood() {
    const event = await newEvent();
    const staff = await addMember(db.owner, ids.orgA);
    const give = (who: Member, what: { quest?: string; amount?: number }) =>
      withRequestContext(db.app, { organizerId: ids.orgA, staffUserId: staff }, () =>
        db.app.query("SELECT staff_award($1, $2, $3, $4, 'Lost points', $5, $6)", [
          event,
          who.enrollment,
          what.quest ?? null,
          what.amount ?? null,
          randomUUID(),
          randomUUID(),
        ]),
      );
    const quest = await newQuest(event, "quiz", QUIZ);
    const awarded = await leftQuiz(event, quest);
    const given = await leftQuiz(event, quest);
    const before = await leftQuiz(event, quest);
    const bonusGiven = await leftRound(event, await newQuest(event, "game", GAME, 20));
    await give(before, { amount: 25 });
    await closeQuest(quest);
    await whileHeld(event, async () => {
      for (let lost = 0; lost < 3; lost += 1) {
        expect(await system("SELECT finish_one_due_quiz() AS o")).toBe("void");
      }
      expect(await system("SELECT close_one_due_round() AS o")).toBe("expired");
    });
    await owner("UPDATE quest SET closes_at = NULL WHERE id = $1", [quest]);
    await give(awarded, { quest });
    await closeQuest(quest);
    await give(given, { amount: 25 });
    await give(bonusGiven, { amount: 25 });

    const between = await leftRound(event, await newQuest(event, "game", GAME, 20));
    await closeRounds(between);
    await give(between, { amount: 25 });
    await copyRound(between, "expired");
    await logLostBonus(between);
    return { awarded, given, before, bonusGiven, between };
  }

  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), "questify-pre-sweep-"));
    for (const file of await readdir(migrations)) {
      if (file < "0204") await cp(join(migrations, file), join(directory, file));
    }
    db = await createTestDatabase(directory);
    other = await connectAsOwner(db);
    pool = new Pool({ connectionString: db.appUrl, max: 2 });
    ids = await seedTwoTenants(db.owner);
    made = { ...(await losses()), ...(await madeGood()) };
    await db.owner.query("BEGIN");
    await db.owner.query(await readFile(join(migrations, FILE), "utf8"));
    await db.owner.query("COMMIT");
  }, 120_000);
  afterAll(async () => {
    await other.end();
    await pool.end();
    await db.close();
    await rm(directory, { recursive: true, force: true });
  });

  it("opens again what a passing error or a suspension voided, and nothing else", async () => {
    expect(await errorOf("event.quiz_voided", "quiz_attempt", made.locked)).toEqual(["55P03"]);
    expect(await errorOf("event.quiz_voided", "quiz_attempt", made.suspended)).toEqual(["ES423"]);
    expect(await errorOf("event.quiz_voided", "quiz_attempt", made.broken)).toEqual(["23514"]);
    expect(await quizOf(made.locked)).toMatchObject({ status: "open" });
    expect(await quizOf(made.suspended)).toMatchObject({ status: "open" });
    expect(await quizOf(made.broken)).toMatchObject({ status: "void" });
    expect(await quizOf(made.left)).toMatchObject({ status: "void" });
  });

  it("gives a quiz being played its clock", async () => {
    expect(await quizOf(made.playing)).toEqual({ status: "open", clock: 32 });
  });

  it("opens one lost round for each member and game, and none beside a round already open", async () => {
    expect(await errorOf("event.game_round_closed", "game_round", made.bonus)).toEqual(["55P03"]);
    expect(await statusOf("game_round", made.bonus)).toEqual(["open"]);
    expect(await statusOf("game_round", made.twice)).toEqual(["expired", "open"]);
    expect(await statusOf("game_round", made.again)).toEqual(["expired", "open"]);
  });

  it("lets the next run pay each of them once, and never an event whose results are final", async () => {
    await owner("UPDATE game_round SET deadline_at = now() WHERE enrollment_id = $1", [
      made.twice.enrollment,
    ]);
    for (let run = 0; run < 2; run += 1) {
      await sweep(finishDueQuizzes);
      await sweep(closeDueRounds);
    }
    expect(await earned(made.locked)).toEqual(["quest 10"]);
    expect(await earned(made.suspended)).toEqual(["quest 10"]);
    expect(await earned(made.bonus)).toEqual(["bonus 20"]);
    expect(await earned(made.twice)).toEqual(["bonus 20"]);
    expect(await quizOf(made.confirmed)).toMatchObject({ status: "void" });
    for (const who of [made.confirmed, made.broken, made.left, made.again]) {
      expect(await earned(who)).toEqual([]);
    }
  });

  it("never pays again what the team may have made good by hand since", async () => {
    await sweep(finishDueQuizzes);
    await sweep(closeDueRounds);
    expect(await earned(made.awarded)).toEqual(["quest 10"]);
    expect(await earned(made.given)).toEqual(["award 25"]);
    expect(await earned(made.bonusGiven)).toEqual(["award 25"]);
    expect(await earned(made.between)).toEqual(["award 25"]);
    expect(await statusOf("quiz_attempt", made.awarded)).toEqual(["void"]);
    expect(await statusOf("quiz_attempt", made.given)).toEqual(["void"]);
    expect(await statusOf("game_round", made.bonusGiven)).toEqual(["expired"]);
    expect(await statusOf("game_round", made.between)).toEqual(["expired", "expired"]);
  });

  it("still pays a lost quiz whose player was given points before it was lost", async () => {
    await sweep(finishDueQuizzes);
    expect(await earned(made.before)).toEqual(["award 25", "quest 10"]);
  });
});
