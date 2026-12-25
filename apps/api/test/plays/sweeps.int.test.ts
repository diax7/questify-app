import { randomUUID } from "node:crypto";
import { Pool, type Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withConnection } from "#src/db/connection";
import { withRequestContext, type RequestContext } from "#src/db/context";
import { closeDueRounds } from "#src/plays/games";
import { finishDueQuizzes } from "#src/plays/quizzes";
import {
  TEST_DATABASE_URL,
  connectAsOwner,
  createTestDatabase,
  seedTwoTenants,
  type TestDatabase,
} from "#test/support/test-db";

type Row = Record<string, unknown>;
type Member = Readonly<{ player: string; enrollment: string }>;

const as = (player: string): RequestContext => ({ playerId: player });
const GAME = { game: "memory_match", level: "easy", attempts: 1, cooldownMinutes: null };
const quizOf = (timerSeconds: number | null, count: number) => ({
  timerSeconds,
  questions: Array.from({ length: count }, (_, i) => ({
    id: `q${i + 1}`,
    text: { en: `Question ${i + 1}` },
    choices: [
      { id: "r", text: { en: "Right" } },
      { id: "w", text: { en: "Wrong" } },
    ],
    right: "r",
  })),
});

/**
 * The lifecycle tick's two sweeps against the database (ADR-849): a passing trouble never costs a player what they
 * earned, one quiz's trouble never holds up another, and what belongs to a suspended event waits for the lift.
 */
describe.skipIf(TEST_DATABASE_URL === undefined)("sweeping quizzes and rounds left open", () => {
  let db: TestDatabase;
  let pool: Pool;
  let other: Client;
  let ids: Awaited<ReturnType<typeof seedTwoTenants>>;
  let counter = 0;

  beforeAll(async () => {
    db = await createTestDatabase();
    // The API waits 2 s for a lock; a short wait here keeps the tests quick.
    pool = new Pool({ connectionString: db.appUrl, max: 3, options: "-c lock_timeout=250" });
    ids = await seedTwoTenants(db.owner);
    other = await connectAsOwner(db);
  });
  afterAll(async () => {
    await other.end();
    await pool.end();
    await db.close();
  });

  const owner = async <T extends Row>(sql: string, values: unknown[] = []) =>
    (await db.owner.query<T>(sql, values)).rows;
  const one = async (sql: string, values: unknown[] = []) =>
    (await owner<{ id: string }>(sql, values))[0]?.id ?? "";
  const query = async <T extends Row>(context: RequestContext, sql: string, values: unknown[]) =>
    withConnection(pool, (client) =>
      withRequestContext(client, context, async () => (await client.query<T>(sql, values)).rows),
    );
  const sweepWith = async (work: typeof finishDueQuizzes) => {
    const codes: unknown[] = [];
    const settled = await work(pool, {
      failed: (error) => codes.push((error as { code?: unknown }).code),
      stopping: () => false,
    });
    return { settled, codes };
  };
  const quizzes = () => sweepWith(finishDueQuizzes);
  const rounds = () => sweepWith(closeDueRounds);

  const newEvent = async () => {
    counter += 1;
    return one(
      `INSERT INTO event (organizer_id, join_code, name_en, status, starts_at, ends_at)
       VALUES ($1, $2, 'Sweep Fest', 'live', now() - interval '1 hour', now() + interval '1 day') RETURNING id`,
      [ids.orgA, `SWEEP${counter}`],
    );
  };
  const newQuest = async (event: string, type: "quiz" | "game", config: object, bonus = 0) => {
    const category = await one(
      "INSERT INTO category (event_id, name_en, completion_bonus) VALUES ($1, 'General', $2) RETURNING id",
      [event, bonus],
    );
    return one(
      `INSERT INTO quest (event_id, category_id, type, title_en, points, type_config)
       VALUES ($1, $2, $3, 'Play', 10, $4) RETURNING id`,
      [event, category, type, JSON.stringify(config)],
    );
  };
  const member = async (event: string): Promise<Member> => {
    counter += 1;
    const player = await one("INSERT INTO player (username) VALUES ($1) RETURNING id", [
      `sweep_player_${counter}`,
    ]);
    const enrollment = await one(
      `INSERT INTO enrollment (organizer_id, event_id, player_id, joined_via) VALUES ($1, $2, $3, 'code') RETURNING id`,
      [ids.orgA, event, player],
    );
    return { player, enrollment };
  };
  /** One right answer, then away: the quiz stays open. */
  const leaveQuiz = async (quest: string, who: Member) => {
    await query(as(who.player), "SELECT quiz_start($1)", [quest]);
    await query(as(who.player), "SELECT quiz_next($1)", [quest]);
    await query(as(who.player), "SELECT quiz_answer($1, 'q1', 'r')", [quest]);
  };
  const closeQuest = (quest: string) =>
    owner("UPDATE quest SET closes_at = now() - interval '1 second' WHERE id = $1", [quest]);
  /** The only attempt at a game, started and never finished; its window is over. */
  const leaveRound = async (quest: string, who: Member) => {
    await query(as(who.player), "SELECT * FROM start_game_round($1, $2, NULL, 1)", [
      quest,
      randomUUID(),
    ]);
    await owner(
      `UPDATE game_round SET issued_at = now() - interval '20 minutes', deadline_at = now() - interval '1 second'
       WHERE enrollment_id = $1`,
      [who.enrollment],
    );
  };
  const attempt = async (who: Member) =>
    (
      await owner<{ status: string; swept: boolean; due_at: Date | null }>(
        "SELECT status, swept, due_at FROM quiz_attempt WHERE enrollment_id = $1",
        [who.enrollment],
      )
    )[0];
  const roundStatus = async (who: Member) =>
    (await owner("SELECT status FROM game_round WHERE enrollment_id = $1", [who.enrollment]))[0]?.[
      "status"
    ];
  const earned = async (who: Member) =>
    (
      await owner<{ kind: string; score_delta: string }>(
        "SELECT kind, score_delta FROM ledger_entry WHERE enrollment_id = $1 ORDER BY id",
        [who.enrollment],
      )
    ).map((entry) => `${entry.kind} ${entry.score_delta}`);
  const lost = async (event: string) =>
    (
      await owner(
        "SELECT action FROM audit_log WHERE event_id = $1 AND action IN ('event.quiz_voided', 'event.game_round_closed')",
        [event],
      )
    ).length;
  /** Holds the event's ranking mark on another connection, as a large bulk award does until it commits. */
  const whileAwarding = async (event: string, work: () => Promise<void>) => {
    await other.query("BEGIN");
    try {
      await other.query(
        "INSERT INTO ranking_repair (event_id) VALUES ($1) ON CONFLICT (event_id) DO UPDATE SET marked_at = now()",
        [event],
      );
      await work();
    } finally {
      await other.query("ROLLBACK");
    }
  };
  const suspend = (event: string) =>
    owner(
      "UPDATE event SET suspended_at = now(), suspension_reason = 'checking a report' WHERE id = $1",
      [event],
    );
  const lift = (event: string) =>
    owner("UPDATE event SET suspended_at = NULL, suspension_reason = NULL WHERE id = $1", [event]);

  describe("quizzes", () => {
    it("pays a quiz on the next run when a lock was held too long, and the others at once", async () => {
      const busy = await newEvent();
      const quiet = await newEvent();
      const [waiting, paid] = [await member(busy), await member(quiet)];
      for (const [event, who] of [
        [busy, waiting],
        [quiet, paid],
      ] as const) {
        const quest = await newQuest(event, "quiz", quizOf(null, 2));
        await leaveQuiz(quest, who);
        await closeQuest(quest);
      }
      await whileAwarding(busy, async () => {
        expect(await quizzes()).toEqual({ settled: 1, codes: ["55P03"] });
        expect(await attempt(waiting)).toMatchObject({ status: "open", swept: false });
        expect(await earned(waiting)).toEqual([]);
        expect(await earned(paid)).toEqual(["quest 10"]);
      });
      expect(await quizzes()).toEqual({ settled: 1, codes: [] });
      expect(await attempt(waiting)).toMatchObject({ status: "finished", swept: true });
      expect(await quizzes()).toEqual({ settled: 0, codes: [] });
      expect(await earned(waiting)).toEqual(["quest 10"]);
      expect(await lost(busy)).toBe(0);
    });

    it("pays a quiz once when two servers take it up at the same moment", async () => {
      const event = await newEvent();
      const quest = await newQuest(event, "quiz", quizOf(null, 2));
      const who = await member(event);
      await leaveQuiz(quest, who);
      await closeQuest(quest);
      const due = await one("SELECT id FROM quiz_attempt WHERE enrollment_id = $1", [
        who.enrollment,
      ]);
      let waiting = 0;
      /** One server's finish of the quiz; `held` runs before its transaction ends. */
      const finish = (held: () => Promise<void> = async () => undefined) =>
        withConnection(pool, (client) =>
          withRequestContext(client, {}, async () => {
            await client.query("SET LOCAL lock_timeout = '20s'");
            waiting = Number((await client.query("SELECT pg_backend_pid() AS pid")).rows[0]?.pid);
            const { rows } = await client.query<{ outcome: string | null }>(
              "SELECT finish_due_quiz($1) AS outcome",
              [due],
            );
            await held();
            return rows[0]?.outcome;
          }),
        );
      const blocked = async () =>
        (
          await owner(
            "SELECT 1 FROM pg_stat_activity WHERE pid = $1 AND wait_event_type = 'Lock'",
            [waiting],
          )
        ).length;
      let second: ReturnType<typeof finish> | undefined;
      const first = await finish(async () => {
        second = finish();
        await expect.poll(blocked, { timeout: 15_000 }).toBe(1);
      });
      // The second had chosen the quiz while it was open: it looks again once the first has let go, and leaves it.
      expect([first, await second]).toEqual(["paid", null]);
      expect(await attempt(who)).toMatchObject({ status: "finished", swept: true });
      expect(await earned(who)).toEqual(["quest 10"]);
      expect(await lost(event)).toBe(0);
    });

    it("leaves a quiz open while the server itself is broken, and pays it once that is fixed", async () => {
      const event = await newEvent();
      const quest = await newQuest(event, "quiz", quizOf(null, 2));
      const who = await member(event);
      await leaveQuiz(quest, who);
      await closeQuest(quest);
      await owner(
        `CREATE FUNCTION test_missing() RETURNS trigger LANGUAGE plpgsql AS $$
         BEGIN PERFORM not_deployed_yet(); RETURN NEW; END $$`,
      );
      await owner(
        "CREATE TRIGGER test_missing BEFORE INSERT ON quest_completion FOR EACH ROW EXECUTE FUNCTION test_missing()",
      );
      try {
        expect(await quizzes()).toEqual({ settled: 0, codes: ["42883"] });
      } finally {
        await owner("DROP TRIGGER test_missing ON quest_completion");
        await owner("DROP FUNCTION test_missing()");
      }
      expect(await attempt(who)).toMatchObject({ status: "open" });
      expect(await quizzes()).toEqual({ settled: 1, codes: [] });
      expect(await earned(who)).toEqual(["quest 10"]);
    });

    it("lets the quizzes of a suspended event or organizer wait, and pays them after the lift", async () => {
      const event = await newEvent();
      const quest = await newQuest(event, "quiz", quizOf(null, 2));
      const who = await member(event);
      await leaveQuiz(quest, who);
      await closeQuest(quest);
      await suspend(event);
      expect(await quizzes()).toEqual({ settled: 0, codes: [] });
      await lift(event);
      await owner(
        `UPDATE organizer SET status = 'paused', suspended_at = now(), suspension_reason = 'checking a report'
         WHERE id = $1`,
        [ids.orgA],
      );
      expect(await quizzes()).toEqual({ settled: 0, codes: [] });
      expect(await attempt(who)).toMatchObject({ status: "open" });
      await owner(
        "UPDATE organizer SET status = 'active', suspended_at = NULL, suspension_reason = NULL WHERE id = $1",
        [ids.orgA],
      );
      expect(await quizzes()).toEqual({ settled: 1, codes: [] });
      expect(await earned(who)).toEqual(["quest 10"]);
      expect(await lost(event)).toBe(0);
    });

    it("runs a quiz's clock from its last question, and lists it once that time and the grace are over", async () => {
      const event = await newEvent();
      const quest = await newQuest(event, "quiz", quizOf(10, 2));
      const who = await member(event);
      const attemptId = async () =>
        one("SELECT id FROM quiz_attempt WHERE enrollment_id = $1", [who.enrollment]);
      const listed = async () =>
        (await query<{ id: string }>({}, "SELECT due_quizzes($1) AS id", [100])).map(
          (row) => row.id,
        );
      const clock = async () =>
        (
          await owner<{ seconds: string | null }>(
            `SELECT extract(epoch FROM t.due_at - s.served_at)::integer::text AS seconds
             FROM quiz_attempt t LEFT JOIN quiz_answer s ON s.attempt_id = t.id AND s.position = t.question_count
             WHERE t.enrollment_id = $1`,
            [who.enrollment],
          )
        )[0]?.seconds;
      await leaveQuiz(quest, who);
      expect(await clock()).toBeNull();
      await query(as(who.player), "SELECT quiz_next($1)", [quest]);
      expect(await clock()).toBe("12");
      expect(await listed()).not.toContain(await attemptId());
      const served = (seconds: number) =>
        owner(
          `UPDATE quiz_answer s SET served_at = now() - make_interval(secs => $2)
           FROM quiz_attempt t WHERE t.id = s.attempt_id AND t.enrollment_id = $1 AND s.position = 2`,
          [who.enrollment, seconds],
        );
      await served(11);
      expect(await listed()).not.toContain(await attemptId());
      await served(13);
      expect(await listed()).toContain(await attemptId());
      expect(await quizzes()).toEqual({ settled: 1, codes: [] });
      expect(await earned(who)).toEqual(["quest 10"]);
    });

    it("gives a quiz without a timer no clock of its own", async () => {
      const event = await newEvent();
      const quest = await newQuest(event, "quiz", quizOf(null, 1));
      const who = await member(event);
      await query(as(who.player), "SELECT quiz_start($1)", [quest]);
      await query(as(who.player), "SELECT quiz_next($1)", [quest]);
      expect(await attempt(who)).toMatchObject({ status: "open", due_at: null });
      expect(await quizzes()).toEqual({ settled: 0, codes: [] });
      await owner("UPDATE event SET ends_at = now() - interval '1 second' WHERE id = $1", [event]);
      expect(await quizzes()).toEqual({ settled: 1, codes: [] });
      expect(await attempt(who)).toMatchObject({ status: "finished" });
    });
  });

  describe("rounds", () => {
    it("pays the category's bonus on the next run when a lock was held too long", async () => {
      const event = await newEvent();
      const quest = await newQuest(event, "game", GAME, 20);
      const who = await member(event);
      await leaveRound(quest, who);
      await whileAwarding(event, async () => {
        expect(await rounds()).toEqual({ settled: 0, codes: ["55P03"] });
        expect(await roundStatus(who)).toBe("open");
      });
      expect(await rounds()).toEqual({ settled: 1, codes: [] });
      expect(await rounds()).toEqual({ settled: 0, codes: [] });
      expect(await roundStatus(who)).toBe("expired");
      expect(await earned(who)).toEqual(["bonus 20"]);
      expect(await lost(event)).toBe(0);
    });

    it("lets a suspended event's rounds wait, and pays their bonus after the lift", async () => {
      const event = await newEvent();
      const quest = await newQuest(event, "game", GAME, 20);
      const who = await member(event);
      await leaveRound(quest, who);
      await suspend(event);
      expect(await rounds()).toEqual({ settled: 0, codes: [] });
      expect(await roundStatus(who)).toBe("open");
      await lift(event);
      expect(await rounds()).toEqual({ settled: 1, codes: [] });
      expect(await earned(who)).toEqual(["bonus 20"]);
    });

    it("closes a round whose bonus can never be paid, and says so in the audit log", async () => {
      const event = await newEvent();
      const quest = await newQuest(event, "game", GAME, 20);
      const who = await member(event);
      await leaveRound(quest, who);
      await owner(
        `CREATE FUNCTION test_refuse() RETURNS trigger LANGUAGE plpgsql AS $$
         BEGIN RAISE EXCEPTION 'refused' USING ERRCODE = 'check_violation'; END $$`,
      );
      await owner(
        "CREATE TRIGGER test_refuse BEFORE INSERT ON category_bonus FOR EACH ROW EXECUTE FUNCTION test_refuse()",
      );
      try {
        expect(await rounds()).toEqual({ settled: 1, codes: [] });
      } finally {
        await owner("DROP TRIGGER test_refuse ON category_bonus");
        await owner("DROP FUNCTION test_refuse()");
      }
      expect(await roundStatus(who)).toBe("expired");
      expect(await earned(who)).toEqual([]);
      expect(await lost(event)).toBe(1);
    });

    it("never closes a round whose window is still open, whoever names it", async () => {
      const event = await newEvent();
      const quest = await newQuest(event, "game", GAME);
      const who = await member(event);
      await query(as(who.player), "SELECT * FROM start_game_round($1, $2, NULL, 1)", [
        quest,
        randomUUID(),
      ]);
      const round = await one("SELECT id FROM game_round WHERE enrollment_id = $1", [
        who.enrollment,
      ]);
      expect(await query({}, "SELECT close_due_round($1) AS outcome", [round])).toEqual([
        { outcome: null },
      ]);
      expect(await roundStatus(who)).toBe("open");
    });
  });

  it("answers nothing to anyone but the system", async () => {
    const event = await newEvent();
    const [quiz, game] = [
      await newQuest(event, "quiz", quizOf(null, 2)),
      await newQuest(event, "game", GAME),
    ];
    const who = await member(event);
    await leaveQuiz(quiz, who);
    await closeQuest(quiz);
    await leaveRound(game, who);
    const quizId = await one("SELECT id FROM quiz_attempt WHERE enrollment_id = $1", [
      who.enrollment,
    ]);
    const roundId = await one("SELECT id FROM game_round WHERE enrollment_id = $1", [
      who.enrollment,
    ]);
    for (const caller of [
      as(who.player),
      { organizerId: ids.orgA, staffUserId: randomUUID() },
      { staffUserId: randomUUID(), isAdmin: true },
      { deviceId: randomUUID() },
    ]) {
      expect(await query(caller, "SELECT due_quizzes($1) AS id", [10])).toEqual([]);
      expect(await query(caller, "SELECT due_rounds($1) AS id", [10])).toEqual([]);
      expect(await query(caller, "SELECT finish_due_quiz($1) AS o", [quizId])).toEqual([
        { o: null },
      ]);
      expect(await query(caller, "SELECT close_due_round($1) AS o", [roundId])).toEqual([
        { o: null },
      ]);
    }
    expect(await attempt(who)).toMatchObject({ status: "open" });
    expect(await roundStatus(who)).toBe("open");
    expect(await quizzes()).toEqual({ settled: 1, codes: [] });
    expect(await rounds()).toEqual({ settled: 1, codes: [] });
  });
});
