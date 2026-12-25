import type { Pool } from "pg";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startLifecycleTick } from "#src/events/tick";

type Logged = { level: string; fields: Record<string, unknown> };

/** What a sweep finds due, by id, and what settling each does: an outcome (null: nothing left to do), or an error. */
type Due = Readonly<Record<string, string | null | Error>>;

/** A sweep's two calls (ADR-849): the ids that are due, then one of them settled. */
function sweepAnswer(due: Due, asked: "due" | "settle", id: unknown) {
  if (asked === "due") {
    return { rows: Object.keys(due).map((key) => ({ id: key })) };
  }
  const outcome = due[String(id)];
  if (outcome instanceof Error) {
    throw outcome;
  }
  return { rows: [{ outcome }] };
}

/** The tick's sweeps: the two calls of each. */
const SWEEPS = {
  rehearsals: ["due_rehearsal_wipes", "ensure_rehearsal_wiped"],
  reservations: ["due_reservations", "expire_reservation"],
  quizzes: ["due_quizzes", "finish_due_quiz"],
  rounds: ["due_rounds", "close_due_round"],
} as const;

/**
 * A pool whose connection answers the tick's statements; `moved` is what the lifecycle call returns, `due` what each
 * sweep finds (nothing by default), `archived` what the archive step returns (none).
 */
function fakePool(
  moved: () => number | Error,
  due: Readonly<Partial<Record<keyof typeof SWEEPS, Due>>> = {},
  archived: () => number | Error = () => 0,
) {
  const statements: string[] = [];
  const client = {
    query: vi.fn(async (sql: string, values: unknown[] = []) => {
      statements.push(sql);
      if (sql.includes("advance_event_lifecycle")) {
        const result = moved();
        if (result instanceof Error) {
          throw result;
        }
        return { rows: [{ count: result }] };
      }
      if (sql.includes("archive_ended_events")) {
        const result = archived();
        if (result instanceof Error) {
          throw result;
        }
        return { rows: [{ count: result }] };
      }
      for (const [name, [list, settle]] of Object.entries(SWEEPS)) {
        if (sql.includes(list) || sql.includes(settle)) {
          const asked = sql.includes(list) ? "due" : "settle";
          return sweepAnswer(due[name as keyof typeof SWEEPS] ?? {}, asked, values[0]);
        }
      }
      return { rows: [] };
    }),
    release: vi.fn(),
  };
  return { pool: { connect: async () => client } as unknown as Pool, statements, client };
}

const start = (pool: Pool, logged: Logged[], random = () => 0.5) =>
  startLifecycleTick({
    pool,
    intervalMs: 1000,
    random,
    log: (level, fields) => logged.push({ level, fields }),
  });

describe("startLifecycleTick", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("calls the lifecycle once per interval in a transaction, and logs only when events moved", async () => {
    const counts = [0, 3];
    const { pool, statements } = fakePool(() => counts.shift() ?? 0);
    const logged: Logged[] = [];
    const tick = start(pool, logged);
    await vi.advanceTimersByTimeAsync(999);
    expect(statements).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(statements.filter((sql) => sql.includes("advance_event_lifecycle"))).toHaveLength(1);
    expect(statements).toContain("BEGIN");
    expect(logged).toEqual([]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(logged).toEqual([
      { level: "info", fields: { event: "event.lifecycle_moved", count: 3 } },
    ]);
    await tick.stop();
  });

  it("spreads its waits by a fifth either way", async () => {
    for (const [random, first] of [
      [0, 800],
      [0.999_999, 1200],
    ] as const) {
      const { pool, statements } = fakePool(() => 0);
      const tick = start(pool, [], () => random);
      await vi.advanceTimersByTimeAsync(first - 1);
      expect(statements).toEqual([]);
      await vi.advanceTimersByTimeAsync(1);
      expect(statements.length).toBeGreaterThan(0);
      await tick.stop();
    }
  });

  it("logs a failure by its name only and keeps going", async () => {
    const failure = Object.assign(new Error("secret detail"), {
      name: "DatabaseError",
      code: "55P03",
    });
    const results: (number | Error)[] = [failure, 1];
    const { pool } = fakePool(() => results.shift() ?? 0);
    const logged: Logged[] = [];
    const tick = start(pool, logged);
    await vi.advanceTimersByTimeAsync(2000);
    expect(logged).toEqual([
      {
        level: "error",
        fields: { event: "event.lifecycle_failed", reason: "DatabaseError", code: "55P03" },
      },
      { level: "info", fields: { event: "event.lifecycle_moved", count: 1 } },
    ]);
    await tick.stop();
  });

  it("names a thrown non-error as unknown", async () => {
    const pool = {
      connect: async () => {
        throw "down";
      },
    } as unknown as Pool;
    const logged: Logged[] = [];
    const tick = start(pool, logged);
    await vi.advanceTimersByTimeAsync(1000);
    expect(logged).toEqual([
      {
        level: "error",
        fields: { event: "event.lifecycle_failed", reason: "unknown", code: null },
      },
      {
        level: "error",
        fields: { event: "review_demo.tick_failed", reason: "unknown", code: null },
      },
      {
        level: "error",
        fields: { event: "event.rehearsal_wipe_failed", reason: "unknown", code: null },
      },
      { level: "error", fields: { event: "reward.expiry_failed", reason: "unknown", code: null } },
      { level: "error", fields: { event: "quiz.sweep_failed", reason: "unknown", code: null } },
      { level: "error", fields: { event: "game.sweep_failed", reason: "unknown", code: null } },
      { level: "error", fields: { event: "ticket.purge_failed", reason: "unknown", code: null } },
      { level: "error", fields: { event: "report.purge_failed", reason: "unknown", code: null } },
      { level: "error", fields: { event: "cheers.count_failed", reason: "unknown", code: null } },
      { level: "error", fields: { event: "cheers.purge_failed", reason: "unknown", code: null } },
      {
        level: "error",
        fields: { event: "owner_email.purge_failed", reason: "unknown", code: null },
      },
      {
        level: "error",
        fields: { event: "join.name_recheck_failed", reason: "unknown", code: null },
      },
      { level: "error", fields: { event: "staff.sweep_failed", reason: "unknown", code: null } },
      { level: "error", fields: { event: "limits.sweep_failed", reason: "unknown", code: null } },
      { level: "error", fields: { event: "guests.purge_failed", reason: "unknown", code: null } },
      { level: "error", fields: { event: "event.archive_failed", reason: "unknown", code: null } },
    ]);
    await tick.stop();
  });

  it("tidies old rows on the first run, then not again for ten minutes (ADR-850)", async () => {
    const { pool, statements } = fakePool(() => 0);
    const tick = start(pool, []);
    const runs = (part: string) => statements.filter((sql) => sql.includes(part)).length;
    await vi.advanceTimersByTimeAsync(600_000);
    expect(runs("advance_event_lifecycle")).toBe(600);
    expect(runs("DELETE FROM staff_session")).toBe(1);
    expect(runs("DELETE FROM auth_throttle")).toBe(1);
    expect(runs("purge_guest_lists(10000)")).toBe(1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(runs("DELETE FROM staff_session")).toBe(2);
    expect(runs("DELETE FROM auth_throttle")).toBe(2);
    expect(runs("purge_guest_lists(10000)")).toBe(2);
    await tick.stop();
  });

  it("tries the tidying again in the next run when it failed, and then rests it", async () => {
    const { pool, client } = fakePool(() => 0);
    const locked = Object.assign(new Error("locked"), { code: "55P03" });
    const asked: string[] = [];
    const answers = await pool.connect();
    const tidying = {
      connect: async () => ({
        ...answers,
        query: async (sql: string, values?: unknown[]) => {
          if (sql.includes("DELETE FROM auth_throttle") && asked.push(sql) === 1) {
            throw locked;
          }
          return client.query(sql, values);
        },
      }),
    } as unknown as Pool;
    const logged: Logged[] = [];
    const tick = start(tidying, logged);
    await vi.advanceTimersByTimeAsync(5000);
    expect(asked).toHaveLength(2);
    expect(logged).toEqual([
      {
        level: "error",
        fields: { event: "limits.sweep_failed", reason: "Error", code: "55P03" },
      },
    ]);
    await tick.stop();
  });

  it("never runs when stopped before its first turn", async () => {
    const { pool, statements } = fakePool(() => 0);
    const tick = start(pool, []);
    await tick.stop();
    await vi.advanceTimersByTimeAsync(5000);
    expect(statements).toEqual([]);
  });

  it("waits for a run in progress on stop, and schedules none after it", async () => {
    let connects = 0;
    let finish: (() => void) | undefined;
    const { pool } = fakePool(() => 0);
    const slowPool = {
      connect: async () => {
        connects += 1;
        if (connects === 1) {
          await new Promise<void>((resolve) => {
            finish = resolve;
          });
        }
        return pool.connect();
      },
    } as unknown as Pool;
    const tick = start(slowPool, []);
    await vi.advanceTimersByTimeAsync(1000);
    expect(connects).toBe(1);
    let stopped = false;
    const stopping = tick.stop().then(() => {
      stopped = true;
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(stopped).toBe(false);
    finish?.();
    await stopping;
    // The lifecycle call, one look each for due rehearsal wipes, reservations, quizzes and game rounds, the ticket
    // sweep, the cheers totals, the report, cheers and owner-email purges, the full-name sweep, the staff and the
    // limits' old rows, the old guest lists and the archive step; nothing after the stop.
    expect(connects).toBe(16);
    await vi.advanceTimersByTimeAsync(5000);
    expect(connects).toBe(16);
  });

  it("finishes the due quizzes and closes the due rounds, and logs only the counts", async () => {
    const { pool } = fakePool(() => 0, {
      quizzes: { "1": "paid", "2": "void" },
      rounds: { "3": "expired" },
    });
    const logged: Logged[] = [];
    const tick = start(pool, logged);
    await vi.advanceTimersByTimeAsync(1000);
    expect(logged).toEqual([
      { level: "info", fields: { event: "quiz.attempts_finished", count: 2 } },
      { level: "info", fields: { event: "game.rounds_closed", count: 1 } },
    ]);
    await tick.stop();
  });

  it("logs a quiz that could not be paid by its code, and still pays the ones after it", async () => {
    const locked = Object.assign(new Error("secret detail"), {
      name: "DatabaseError",
      code: "55P03",
    });
    const { pool } = fakePool(() => 0, { quizzes: { "1": locked, "2": "paid" } });
    const logged: Logged[] = [];
    const tick = start(pool, logged);
    await vi.advanceTimersByTimeAsync(1000);
    expect(logged).toEqual([
      {
        level: "error",
        fields: { event: "quiz.sweep_failed", reason: "DatabaseError", code: "55P03" },
      },
      { level: "info", fields: { event: "quiz.attempts_finished", count: 1 } },
    ]);
    await tick.stop();
  });

  it("starts no further quiz once the server is stopping", async () => {
    let tick: ReturnType<typeof start> | undefined;
    let stopped: Promise<void> | undefined;
    const { pool, statements, client } = fakePool(() => 0, {
      quizzes: { "1": "paid", "2": "paid", "3": "paid" },
    });
    const answer = client.query.getMockImplementation();
    client.query.mockImplementation(async (sql: string, values?: unknown[]) => {
      if (sql.includes("finish_due_quiz")) {
        stopped ??= tick?.stop();
      }
      return answer?.(sql, values) ?? { rows: [] };
    });
    tick = start(pool, []);
    await vi.advanceTimersByTimeAsync(1000);
    await stopped;
    expect(statements.filter((sql) => sql.includes("finish_due_quiz"))).toHaveLength(1);
  });

  it("purges help-desk tickets past their 90 days once a run, and logs only the count", async () => {
    const { pool, statements, client } = fakePool(() => 0);
    const answer = client.query.getMockImplementation();
    const purged = [4, 0];
    // The fake's own answers are typed by what it knows; the sweep's row is one more shape.
    const sweep = async (sql: string) => {
      if (sql.includes("purge_ended_tickets")) {
        statements.push(sql);
        return { rows: [{ purged: purged.shift() ?? 0 }] };
      }
      return answer === undefined ? { rows: [] } : answer(sql);
    };
    client.query.mockImplementation(sweep as unknown as NonNullable<typeof answer>);
    const logged: Logged[] = [];
    const tick = start(pool, logged);
    await vi.advanceTimersByTimeAsync(2000);
    expect(statements.filter((sql) => sql.includes("purge_ended_tickets(1000)"))).toHaveLength(2);
    expect(logged).toEqual([{ level: "info", fields: { event: "ticket.purged", count: 4 } }]);
    await tick.stop();
  });

  it("purges content reports 180 days after handling once a run, and logs only the count (T-705b)", async () => {
    const { pool, statements, client } = fakePool(() => 0);
    const answer = client.query.getMockImplementation();
    const purged = [3, 0];
    const sweep = async (sql: string) => {
      if (sql.includes("purge_handled_reports")) {
        statements.push(sql);
        return { rows: [{ count: purged.shift() ?? 0 }] };
      }
      return answer === undefined ? { rows: [] } : answer(sql);
    };
    client.query.mockImplementation(sweep as unknown as NonNullable<typeof answer>);
    const logged: Logged[] = [];
    const tick = start(pool, logged);
    await vi.advanceTimersByTimeAsync(2000);
    expect(statements.filter((sql) => sql.includes("purge_handled_reports(1000)"))).toHaveLength(2);
    expect(logged).toEqual([{ level: "info", fields: { event: "report.purged", count: 3 } }]);
    await tick.stop();
  });

  it("adds the settled cheers of the live moments to their totals once a run, and logs only the count", async () => {
    const { pool, statements, client } = fakePool(() => 0);
    const answer = client.query.getMockImplementation();
    const moved = [2, 0];
    const addUp = async (sql: string) => {
      if (sql.includes("cheers_add_up")) {
        statements.push(sql);
        return { rows: [{ count: moved.shift() ?? 0 }] };
      }
      return answer === undefined ? { rows: [] } : answer(sql);
    };
    client.query.mockImplementation(addUp as unknown as NonNullable<typeof answer>);
    const logged: Logged[] = [];
    const tick = start(pool, logged);
    await vi.advanceTimersByTimeAsync(2000);
    expect(statements.filter((sql) => sql.includes("cheers_add_up()"))).toHaveLength(2);
    expect(logged).toEqual([{ level: "info", fields: { event: "cheers.counted", count: 2 } }]);
    await tick.stop();
  });

  it("purges the cheers of moments ended 3 days ago, 5,000 a run, and logs only the count (T-509)", async () => {
    const { pool, statements, client } = fakePool(() => 0);
    const answer = client.query.getMockImplementation();
    const purged = [5000, 0];
    const sweep = async (sql: string) => {
      if (sql.includes("cheers_purge")) {
        statements.push(sql);
        return { rows: [{ count: purged.shift() ?? 0 }] };
      }
      return answer === undefined ? { rows: [] } : answer(sql);
    };
    client.query.mockImplementation(sweep as unknown as NonNullable<typeof answer>);
    const logged: Logged[] = [];
    const tick = start(pool, logged);
    await vi.advanceTimersByTimeAsync(2000);
    expect(statements.filter((sql) => sql.includes("cheers_purge(5000)"))).toHaveLength(2);
    expect(logged).toEqual([{ level: "info", fields: { event: "cheers.purged", count: 5000 } }]);
    await tick.stop();
  });

  it("checks stored full names again page by page until a short page, and logs only the count (ADR-817)", async () => {
    const { pool, statements, client } = fakePool(() => 0);
    const answer = client.query.getMockImplementation();
    const pages = [2000, 2000, 5];
    const sweep = async (sql: string) => {
      if (sql.includes("name_flag_sweep")) {
        statements.push(sql);
        return { rows: [{ count: pages.shift() ?? 0 }] };
      }
      return answer === undefined ? { rows: [] } : answer(sql);
    };
    client.query.mockImplementation(sweep as unknown as NonNullable<typeof answer>);
    const logged: Logged[] = [];
    const tick = start(pool, logged);
    await vi.advanceTimersByTimeAsync(1000);
    expect(statements.filter((sql) => sql.includes("name_flag_sweep($1)"))).toHaveLength(3);
    expect(logged).toEqual([
      { level: "info", fields: { event: "join.names_rechecked", count: 4005 } },
    ]);
    await tick.stop();
  });

  it("returns the due reservations, and logs only the count", async () => {
    const { pool, statements } = fakePool(() => 0, {
      reservations: { a: "expired", b: null, c: "expired" },
    });
    const logged: Logged[] = [];
    const tick = start(pool, logged);
    await vi.advanceTimersByTimeAsync(1000);
    expect(statements.filter((sql) => sql.includes("expire_reservation"))).toHaveLength(3);
    expect(logged).toEqual([
      { level: "info", fields: { event: "reward.reservations_expired", count: 2 } },
    ]);
    await tick.stop();
  });

  it.each([
    ["rehearsals", "event.rehearsal_wipe_failed", "event.rehearsals_wiped"],
    ["reservations", "reward.expiry_failed", "reward.reservations_expired"],
    ["quizzes", "quiz.sweep_failed", "quiz.attempts_finished"],
    ["rounds", "game.sweep_failed", "game.rounds_closed"],
  ])(
    "logs one of the %s that fails by its code, and still settles the others",
    async (name, failed, done) => {
      const broken = Object.assign(new Error("secret detail"), {
        name: "DatabaseError",
        code: "23514",
      });
      const { pool } = fakePool(() => 0, { [name]: { a: broken, b: "ok", c: "ok" } });
      const logged: Logged[] = [];
      const tick = start(pool, logged);
      await vi.advanceTimersByTimeAsync(1000);
      expect(logged).toEqual([
        { level: "error", fields: { event: failed, reason: "DatabaseError", code: "23514" } },
        { level: "info", fields: { event: done, count: 2 } },
      ]);
      await tick.stop();
    },
  );

  it("archives last, after the steps that settle holds and tickets, and logs only the count", async () => {
    const counts = [2, 0];
    const { pool, statements } = fakePool(
      () => 0,
      {},
      () => counts.shift() ?? 0,
    );
    const logged: Logged[] = [];
    const tick = start(pool, logged);
    await vi.advanceTimersByTimeAsync(2000);
    const at = (name: string) => statements.findIndex((sql) => sql.includes(name));
    expect(statements.filter((sql) => sql.includes("archive_ended_events"))).toHaveLength(2);
    for (const before of ["advance_event_lifecycle", "due_reservations", "purge_ended_tickets"]) {
      expect(at(before), before).toBeGreaterThanOrEqual(0);
      expect(at("archive_ended_events"), before).toBeGreaterThan(at(before));
    }
    expect(logged).toEqual([{ level: "info", fields: { event: "event.archived", count: 2 } }]);
    await tick.stop();
  });

  it("logs a failed archive step by its name and SQLSTATE, after the other steps ran", async () => {
    const failure = Object.assign(new Error("secret"), { name: "DatabaseError", code: "40001" });
    const { pool } = fakePool(
      () => 1,
      {},
      () => failure,
    );
    const logged: Logged[] = [];
    const tick = start(pool, logged);
    await vi.advanceTimersByTimeAsync(1000);
    expect(logged).toEqual([
      { level: "info", fields: { event: "event.lifecycle_moved", count: 1 } },
      {
        level: "error",
        fields: { event: "event.archive_failed", reason: "DatabaseError", code: "40001" },
      },
    ]);
    await tick.stop();
  });

  it("wipes each due rehearsal in its own call, and logs only how many it wiped", async () => {
    const { pool, statements } = fakePool(() => 0, { rehearsals: { e1: "wiped", e2: "wiped" } });
    const logged: Logged[] = [];
    const tick = start(pool, logged);
    await vi.advanceTimersByTimeAsync(1000);
    expect(statements.filter((sql) => sql.includes("ensure_rehearsal_wiped"))).toHaveLength(2);
    expect(logged).toEqual([
      { level: "info", fields: { event: "event.rehearsals_wiped", count: 2 } },
    ]);
    await tick.stop();
    const quiet = fakePool(() => 0, { rehearsals: { e1: null } });
    const none: Logged[] = [];
    const second = start(quiet.pool, none);
    await vi.advanceTimersByTimeAsync(1000);
    expect(none).toEqual([]);
    await second.stop();
  });
});
