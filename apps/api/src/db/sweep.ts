import type { Pool, QueryResultRow } from "pg";
import { withConnection } from "#src/db/connection";
import { withRequestContext } from "#src/db/context";

/** The most one run lists. Its time is the real limit; this only keeps the list short. */
export const SWEEP_BATCH = 1000;

/**
 * About how long one run settles, so the steps after it are not held up. Paying one took 11 to 20 ms on a busy machine
 * (ADR-849), so a run settles several hundred and the next takes the rest.
 */
export const SWEEP_BUDGET_MS = 10_000;

/** A sweep's two calls of the database. */
export type SweepCalls = Readonly<{
  /** The ids that are due now, at most `$1` of them, as `id`. */
  due: string;
  /** Settles the one with the id `$1`, as `outcome`: null when nothing was left to do. */
  settle: string;
}>;

/** What the lifecycle run hands its steps: where a failure is reported, and whether the server is stopping. */
export type SweepRun = Readonly<{
  failed: (error: unknown) => void;
  stopping: () => boolean;
  /** Where in its list the run begins; replaced in tests. */
  random?: () => number;
}>;

/** One statement in a transaction of its own as the system: no player, team, staff member or device is named. */
export async function asSystem<T extends QueryResultRow>(
  pool: Pool,
  sql: string,
  values: readonly (string | number)[],
): Promise<T[]> {
  return withConnection(pool, (client) =>
    withRequestContext(client, {}, async () => (await client.query<T>(sql, [...values])).rows),
  );
}

/**
 * The list from a random place on, then what stands before that place. A few that fail on every run, each after waiting
 * for its lock, would otherwise stand in front each time and use up the time of the others.
 */
export function fromAnywhere<T>(due: readonly T[], random: () => number = Math.random): T[] {
  const start = Math.floor(random() * due.length);
  return [...due.slice(start), ...due.slice(0, start)];
}

/** Settles one in its own transaction; whether there was something left to settle. */
async function settles(pool: Pool, sql: string, id: string): Promise<boolean> {
  const [row] = await asSystem<{ outcome: string | null }>(pool, sql, [id]);
  return (row?.outcome ?? null) !== null;
}

/** Passes on the first failure of each kind (its SQLSTATE), and no other of that kind. */
function firstOfEachKind(failed: SweepRun["failed"]): SweepRun["failed"] {
  const seen = new Set<unknown>();
  return (error) => {
    const { code } = error as { code?: unknown };
    if (!seen.has(code)) {
      seen.add(code);
      failed(error);
    }
  };
}

/**
 * Settles what is due, each in its own transaction as the system, until the list or the run's time is used up or the
 * server stops. One that fails stays as it was for the next run and holds up no other (ADR-849); each kind of failure
 * is reported once a run. Answers how many it settled.
 */
export async function sweep(pool: Pool, calls: SweepCalls, run: SweepRun): Promise<number> {
  const until = Date.now() + SWEEP_BUDGET_MS;
  const failed = firstOfEachKind(run.failed);
  let settled = 0;
  const due = await asSystem<{ id: string }>(pool, calls.due, [SWEEP_BATCH]);
  for (const { id } of fromAnywhere(due, run.random)) {
    if (run.stopping() || Date.now() >= until) {
      break;
    }
    try {
      settled += (await settles(pool, calls.settle, id)) ? 1 : 0;
    } catch (error) {
      failed(error);
    }
  }
  return settled;
}
