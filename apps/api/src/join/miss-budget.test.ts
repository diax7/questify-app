import type { Pool, PoolClient } from "pg";
import { describe, expect, it } from "vitest";
import { withMissBudget, type JoinDeps } from "#src/join/join";

const MINUTE = { max: 5, windowSeconds: 60 };
const DAY = { max: 9, windowSeconds: 86_400 };
const BUDGET = { key: Buffer.from("someone"), limits: [MINUTE, DAY] };

type Answers = Readonly<{ minuteWait?: number; dayWait?: number; listed?: boolean }>;

/** A pool that counts what is borrowed; the waits are what each limit's query answers, `listed` the public list's. */
function deps(answers: Answers = {}) {
  const seen = { borrowed: 0, returned: 0, recorded: 0 };
  const client = {
    query: async (sql: string, values: readonly unknown[]) => {
      if (sql.startsWith("INSERT INTO auth_throttle")) {
        seen.recorded += 1;
        return { rows: [{ at: "now" }] };
      }
      if (sql.includes("FROM auth_throttle")) {
        const wait = values[2] === DAY.windowSeconds ? answers.dayWait : answers.minuteWait;
        return { rows: wait === undefined ? [] : [{ wait }] };
      }
      return { rows: [{ listed: answers.listed === true }] };
    },
    release: () => {
      seen.returned += 1;
    },
  } as unknown as PoolClient;
  const connect = async () => {
    seen.borrowed += 1;
    return client;
  };
  return { deps: { pool: { connect } as unknown as Pool } as JoinDeps, seen, client };
}

const neverLookedUp = () => Promise.reject(new Error("never looked up"));

describe("withMissBudget (ADR-847)", () => {
  it("looks a right code up on one connection and records nothing", async () => {
    const { deps: join, seen, client } = deps();
    const got = await withMissBudget(join, BUDGET, async (given) => given === client);
    expect(got).toBe(true);
    expect(seen).toEqual({ borrowed: 1, returned: 1, recorded: 0 });
  });

  it("records a wrong code once, after the lookup", async () => {
    const { deps: join, seen } = deps();
    const got = await withMissBudget(join, BUDGET, async () => {
      expect(seen.recorded).toBe(0);
      return null;
    });
    expect(got).toBeNull();
    expect(seen).toEqual({ borrowed: 1, returned: 1, recorded: 1 });
  });

  it("holds a lookup that failed against nobody", async () => {
    const { deps: join, seen } = deps();
    const busy = Object.assign(new Error("lock timeout"), { code: "55P03" });
    await expect(withMissBudget(join, BUDGET, () => Promise.reject(busy))).rejects.toBe(busy);
    expect(seen).toEqual({ borrowed: 1, returned: 1, recorded: 0 });
  });

  it("refuses without a lookup once the budget is used up", async () => {
    const { deps: join } = deps({ minuteWait: 42 });
    await expect(withMissBudget(join, BUDGET, neverLookedUp)).resolves.toEqual({
      kind: "throttled",
      retryAfterSeconds: 42,
    });
    await expect(withMissBudget(join, BUDGET, neverLookedUp, "UNLIST")).resolves.toEqual({
      kind: "throttled",
      retryAfterSeconds: 42,
    });
  });

  it("waits for every limit: the longest wait is the answer", async () => {
    for (const [answers, retryAfterSeconds] of [
      [{ dayWait: 7000 }, 7000],
      [{ minuteWait: 42, dayWait: 7000 }, 7000],
      [{ minuteWait: 42, dayWait: 3 }, 42],
    ] as const) {
      const got = await withMissBudget(deps(answers).deps, BUDGET, neverLookedUp);
      expect(got).toEqual({ kind: "throttled", retryAfterSeconds });
    }
  });

  it("still looks up a code the public list shows", async () => {
    const { deps: join, seen } = deps({ minuteWait: 42, listed: true });
    await expect(withMissBudget(join, BUDGET, async () => "event", "LISTED")).resolves.toBe(
      "event",
    );
    expect(seen).toEqual({ borrowed: 1, returned: 1, recorded: 0 });
  });
});
