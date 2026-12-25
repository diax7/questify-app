import type { Pool } from "pg";
import { describe, expect, it, vi } from "vitest";
import { BATCH_SIZE, payDueEvents, settleAndPay } from "#src/community/payer";

type Answer = (sql: string, values: unknown[]) => Record<string, unknown>[] | Error;

/** A pool whose connection answers each statement through `answer`, keeping the statements and their values. */
function fakePool(answer: Answer) {
  const statements: { sql: string; values: unknown[] }[] = [];
  const client = {
    query: vi.fn(async (sql: string, values: unknown[] = []) => {
      if (["BEGIN", "COMMIT", "ROLLBACK"].includes(sql) || sql.includes("set_config")) {
        return { rows: [] };
      }
      statements.push({ sql, values });
      const rows = answer(sql, values);
      if (rows instanceof Error) {
        throw rows;
      }
      return { rows };
    }),
    release: vi.fn(),
  };
  return { pool: { connect: async () => client } as unknown as Pool, statements };
}

const pgError = (code: string) => Object.assign(new Error("database refusal"), { code });
const CONTEXT = {
  organizerId: "11111111-1111-4111-8111-111111111111",
  staffUserId: "22222222-2222-4222-8222-222222222222",
};
const REQUEST = { eventId: "33333333-3333-4333-8333-333333333333", requestId: "req-1" };

/** A platform where each event owes this many batches; an error is what paying it always answers. */
const platform = (owing: Readonly<Record<string, number | Error>>) => {
  const left = new Map(Object.entries(owing));
  return fakePool((sql, values) => {
    if (sql.includes("community_due_events")) {
      return Object.keys(owing).map((id) => ({ id }));
    }
    const event = String(values[1]);
    const owed = left.get(event) ?? 0;
    if (owed instanceof Error) {
      return owed;
    }
    left.set(event, owed - 1);
    return owed > 0 ? [{ step_id: "s", paid: 500, skipped: 2 }] : [];
  });
};

/** Pays a platform for a second by a clock that stands still, beginning at its first event unless `run` says otherwise. */
const pay = async (
  fake: ReturnType<typeof platform>,
  run: Readonly<{ now?: () => number; random?: () => number; stopping?: () => boolean }> = {},
) => {
  const failed: [string, unknown][] = [];
  const totals = await payDueEvents(fake.pool, {
    budgetMs: 1000,
    now: run.now ?? (() => 0),
    random: run.random ?? (() => 0),
    failed: (eventId, error) => failed.push([eventId, (error as { code?: unknown }).code]),
    stopping: run.stopping ?? (() => false),
  });
  const asked = fake.statements.slice(1).map(({ values }) => values);
  return { totals, failed, asked, listed: fake.statements[0] };
};

describe("payDueEvents", () => {
  it("asks once which events owe something, then pays each by itself until nothing is due", async () => {
    const { totals, failed, asked, listed } = await pay(platform({ a: 2, b: 1 }));
    expect(listed).toEqual({ sql: "SELECT community_due_events($1) AS id", values: [1000] });
    expect(asked).toEqual(["a", "a", "a", "b", "b"].map((event) => [BATCH_SIZE, event]));
    expect(totals).toEqual({ batches: 3, paid: 1500, skipped: 6 });
    expect(failed).toEqual([]);
    expect((await pay(platform({}))).totals).toEqual({ batches: 0, paid: 0, skipped: 0 });
  });

  it("goes on past an event it cannot pay, and names it", async () => {
    const { totals, failed } = await pay(platform({ a: pgError("55P03"), b: 2 }));
    expect(totals).toEqual({ batches: 2, paid: 1000, skipped: 4 });
    expect(failed).toEqual([["a", "55P03"]]);
  });

  it("begins at any of them, so one that uses up the time does not always come first", async () => {
    const { asked } = await pay(platform({ a: 1, b: 1, c: 1 }), { random: () => 0.7 });
    expect([...new Set(asked.map((values) => values[1]))]).toEqual(["c", "a", "b"]);
  });

  it("stops when its time is used up, in the middle of an event or between two", async () => {
    let clock = 0;
    const now = () => {
      clock += 300;
      return clock;
    };
    const { totals, asked } = await pay(platform({ a: 9, b: 9 }), { now });
    expect(totals.batches).toBe(2);
    expect(asked.every((values) => values[1] === "a")).toBe(true);
  });

  it("stops after the batch in hand when the server stops", async () => {
    const fake = platform({ a: 9, b: 9 });
    const batches = () => fake.statements.filter(({ sql }) => sql.includes("pay_community")).length;
    const { totals } = await pay(fake, { stopping: () => batches() === 1 });
    expect(totals.batches).toBe(1);
  });
});

const settle = (answer: Answer) => settleAndPay({ pool: fakePool(answer).pool }, CONTEXT, REQUEST);

describe("settleAndPay", () => {
  it("answers the goals and rewards still left, paying while any is due", async () => {
    expect(
      await settle((sql) => (sql.includes("community_paying") ? [{ goals: "2", due: "3" }] : [])),
    ).toEqual({ kind: "done", value: { status: "paying", goals: 2, due: 3 } });
    expect(
      await settle((sql) => (sql.includes("community_paying") ? [{ goals: "1", due: "0" }] : [])),
    ).toEqual({ kind: "done", value: { status: "paid", goals: 1, due: 0 } });
  });

  it("settles with the event and the request only; the database decides may-start (T-711b)", async () => {
    const fake = fakePool(() => []);
    await settleAndPay({ pool: fake.pool }, CONTEXT, REQUEST);
    expect(fake.statements[0]).toEqual({
      sql: "SELECT settle_community($1, $2)",
      values: [REQUEST.eventId, REQUEST.requestId],
    });
  });

  it("answers nothing left when the count comes back empty", async () => {
    expect(await settle(() => [])).toEqual({
      kind: "done",
      value: { status: "paid", goals: 0, due: 0 },
    });
  });

  it("answers the refusal of the settle, and of the count after paying", async () => {
    expect(
      await settle((sql) => (sql.includes("settle_community") ? pgError("CO403") : [])),
    ).toEqual({ kind: "owner_only" });
    expect(
      await settle((sql) => (sql.includes("community_paying") ? pgError("CS409") : [])),
    ).toEqual({ kind: "settling" });
  });
});
