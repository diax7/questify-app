import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  OLD_ATTEMPTS_BUDGET_MS,
  OLD_ATTEMPTS_PART,
  purgeOldAttempts,
  purgeStaffSignIn,
} from "#src/auth/old-rows";
import { fakePool } from "#test/support/fake-pool";

/** A database whose table of attempts gives up this many rows, call after call. */
function attempts(parts: readonly number[], onPart: () => void = () => undefined) {
  const left = [...parts];
  const asked: unknown[] = [];
  const { pool } = fakePool((sql, values) => {
    if (!sql.includes("DELETE FROM auth_throttle")) {
      throw new Error(`unexpected statement: ${sql}`);
    }
    asked.push(values[0]);
    onPart();
    return { rows: [], rowCount: left.shift() ?? 0 };
  });
  return { pool, asked };
}

const goesOn = { stopping: () => false };

describe("purgeOldAttempts", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("deletes part after part until one is not full, and answers how many went", async () => {
    const { pool, asked } = attempts([OLD_ATTEMPTS_PART, OLD_ATTEMPTS_PART, 7, 99]);
    expect(await purgeOldAttempts(pool, goesOn)).toBe(2 * OLD_ATTEMPTS_PART + 7);
    expect(asked).toEqual([OLD_ATTEMPTS_PART, OLD_ATTEMPTS_PART, OLD_ATTEMPTS_PART]);
  });

  it("asks once when nothing is old", async () => {
    const { pool, asked } = attempts([0]);
    expect(await purgeOldAttempts(pool, goesOn)).toBe(0);
    expect(asked).toHaveLength(1);
  });

  it("leaves the rest to the next run once its time is used up", async () => {
    const full = Array.from({ length: 9 }, () => OLD_ATTEMPTS_PART);
    const { pool, asked } = attempts(full, () =>
      vi.advanceTimersByTime(OLD_ATTEMPTS_BUDGET_MS / 3),
    );
    expect(await purgeOldAttempts(pool, goesOn)).toBe(3 * OLD_ATTEMPTS_PART);
    expect(asked).toHaveLength(3);
  });

  it("stops after the part it is at when the server stops", async () => {
    const { pool, asked } = attempts([OLD_ATTEMPTS_PART, OLD_ATTEMPTS_PART]);
    expect(await purgeOldAttempts(pool, { stopping: () => true })).toBe(OLD_ATTEMPTS_PART);
    expect(asked).toHaveLength(1);
  });
});

describe("purgeStaffSignIn", () => {
  it("answers how many sessions, codes, links, sign-ups and invite emails went, together", async () => {
    const went: Readonly<Record<string, number>> = {
      "DELETE FROM staff_session": 1,
      "DELETE FROM staff_login_challenge": 20,
      "DELETE FROM staff_password_reset": 300,
      "DELETE FROM staff_signup": 4000,
    };
    const { pool, queries } = fakePool((sql) =>
      sql.includes("sweep_operator_invites")
        ? { rows: [{ cleared: 50_000 }] }
        : { rows: [], rowCount: went[sql] ?? 0 },
    );
    expect(await purgeStaffSignIn(pool)).toBe(54_321);
    expect(queries).toEqual([...Object.keys(went), "SELECT sweep_operator_invites() AS cleared"]);
  });
});
