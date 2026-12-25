import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SWEEP_BATCH, SWEEP_BUDGET_MS, fromAnywhere, sweep, type SweepCalls } from "#src/db/sweep";
import { fakePool, pgError } from "#test/support/fake-pool";

const CALLS: SweepCalls = { due: "SELECT due", settle: "SELECT settle" };

/** A database with these ids due, whose settling answers `settle` (an error is raised); every call is kept in order. */
function database(due: readonly string[], settle: (id: string) => string | null | Error) {
  const asked: unknown[] = [];
  let connections = 0;
  const { pool } = fakePool((sql, values) => {
    asked.push([sql, values[0]]);
    if (sql === CALLS.due) {
      return { rows: due.map((id) => ({ id })) };
    }
    const outcome = settle(String(values[0]));
    if (outcome instanceof Error) {
      throw outcome;
    }
    return { rows: [{ outcome }] };
  });
  const connect = pool.connect.bind(pool);
  pool.connect = (async () => {
    connections += 1;
    return connect();
  }) as typeof pool.connect;
  return { pool, asked, connections: () => connections };
}

/** A run that begins at the front of its list. */
const run = (stopping: () => boolean = () => false) => {
  const errors: unknown[] = [];
  return { errors, failed: (error: unknown) => errors.push(error), stopping, random: () => 0 };
};

/** The first two wait for a lock until the run's time is gone. */
const stuckInFront = (id: string) => {
  const stuck = id === "a" || id === "b";
  vi.advanceTimersByTime(stuck ? SWEEP_BUDGET_MS : 0);
  return stuck ? pgError({ code: "55P03" }) : "paid";
};

describe("sweep", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("asks once what is due, then settles each in a transaction of its own", async () => {
    const { pool, asked, connections } = database(["1", "2"], () => "paid");
    expect(await sweep(pool, CALLS, run())).toBe(2);
    expect(asked).toEqual([
      ["SELECT due", SWEEP_BATCH],
      ["SELECT settle", "1"],
      ["SELECT settle", "2"],
    ]);
    expect(connections()).toBe(3);
  });

  it("counts only what it settled itself", async () => {
    const { pool } = database(["1", "2", "3"], (id) => (id === "2" ? null : "void"));
    expect(await sweep(pool, CALLS, run())).toBe(2);
    expect(await sweep(database([], () => "paid").pool, CALLS, run())).toBe(0);
  });

  it("goes on past one that fails, and reports each kind of failure once", async () => {
    const locked = pgError({ code: "55P03" });
    const broken = pgError({ code: "42883" });
    const failures: Record<string, Error> = {
      a: locked,
      b: pgError({ code: "55P03" }),
      d: broken,
    };
    const { pool } = database(["a", "b", "c", "d", "e"], (id) => failures[id] ?? "paid");
    const report = run();
    expect(await sweep(pool, CALLS, report)).toBe(2);
    expect(report.errors).toEqual([locked, broken]);
  });

  it("begins anywhere in its list, so what keeps failing at the front takes nobody else's time", async () => {
    const { pool } = database(["a", "b", "c", "d"], stuckInFront);
    expect(await sweep(pool, CALLS, run())).toBe(0);
    expect(await sweep(pool, CALLS, { ...run(), random: () => 0.5 })).toBe(2);
  });

  it("throws when it cannot even ask what is due", async () => {
    const { pool } = fakePool(() => {
      throw pgError({ code: "57014" });
    });
    await expect(sweep(pool, CALLS, run())).rejects.toMatchObject({ code: "57014" });
  });

  it("leaves the rest for the next run when its time is used up", async () => {
    const { pool, asked } = database(["1", "2", "3", "4"], (id) => {
      vi.advanceTimersByTime(id === "2" ? SWEEP_BUDGET_MS : 0);
      return "paid";
    });
    expect(await sweep(pool, CALLS, run())).toBe(2);
    expect(asked).toHaveLength(3);
  });

  it("ends after the one in hand when the server stops", async () => {
    let stopping = false;
    const { pool, asked } = database(["1", "2", "3"], () => {
      stopping = true;
      return "paid";
    });
    expect(
      await sweep(
        pool,
        CALLS,
        run(() => stopping),
      ),
    ).toBe(1);
    expect(asked).toHaveLength(2);
  });
});

describe("fromAnywhere", () => {
  it("keeps every item and the order, from the place on that chance picks", () => {
    const due = ["a", "b", "c", "d"];
    expect([0, 0.25, 0.5, 0.999].map((at) => fromAnywhere(due, () => at).join(""))).toEqual([
      "abcd",
      "bcda",
      "cdab",
      "dabc",
    ]);
    expect(fromAnywhere([], () => 0.5)).toEqual([]);
    expect(fromAnywhere(due).toSorted()).toEqual(due);
  });
});
