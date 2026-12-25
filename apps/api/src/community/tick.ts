import type { Pool } from "pg";
import { payDueEvents } from "#src/community/payer";
import { asSystem } from "#src/db/sweep";
import { trackRun } from "#src/telemetry/runs";

/** How long one tick pays before it leaves the rest to the next (ADR-223, Q-187). */
export const COMMUNITY_PAY_BUDGET_MS = 2000;
/** Each wait is the interval, give or take a fifth, so instances started together drift apart. */
const JITTER = 0.2;

export type CommunityTickDeps = Readonly<{
  pool: Pool;
  intervalMs: number;
  log: (level: "info" | "error", fields: Record<string, unknown>) => void;
  /** Spreads several API instances apart, in time and over the events they pay; replaced in tests. */
  random?: () => number;
  /** The clock the pay budget reads; replaced in tests. */
  now?: () => number;
}>;

export type CommunityTick = Readonly<{
  /** Stops the timer and waits for a run in progress. */
  stop: () => Promise<void>;
}>;

type Health = Readonly<{
  behind: readonly string[];
  stuckSteps: number;
  stuckRows: number;
  blocker: Readonly<{ pid: number; app: string }> | null;
}>;

const codeOf = (error: unknown): unknown => (error as { code?: unknown } | undefined)?.code ?? null;

/** Logs what is more than two minutes behind: goals not counted, rewards not paid. */
function reportHealth(log: CommunityTickDeps["log"], state: Health): void {
  if (state.behind.length > 0) {
    log("error", {
      event: "community.settle_behind",
      goals: state.behind,
      blockerPid: state.blocker?.pid ?? null,
      blockerApp: state.blocker?.app ?? null,
    });
  }
  if (state.stuckRows > 0) {
    log("error", {
      event: "community.payout_stuck",
      steps: state.stuckSteps,
      rows: state.stuckRows,
    });
  }
}

/**
 * The community tick (ADR-222, ADR-223): every interval it settles each goal with work, one transaction each in the
 * system context (`settle_goal`, SKIP LOCKED, so several instances are harmless), then pays due rewards event by event
 * for up to 2 s, then reads the health and logs what is behind. Logs carry ids, counts and SQLSTATEs only, never personal
 * data. A failure is logged and the next run tries again; it stops neither the other goals and events nor the server. A
 * run stops early for a shutdown.
 */
export function startCommunityTick(deps: CommunityTickDeps): CommunityTick {
  const random = deps.random ?? Math.random;
  let timer: NodeJS.Timeout | undefined;
  let running: Promise<void> | undefined;
  let stopped = false;

  const settleOne = async (goal: string): Promise<void> => {
    try {
      await asSystem(deps.pool, "SELECT settle_goal($1)", [goal]);
    } catch (error) {
      const blind = codeOf(error) === "CV500";
      deps.log("error", {
        event: blind ? "community.settle_blind" : "community.settle_failed",
        goal,
        code: codeOf(error),
      });
    }
  };

  const settleAll = async (): Promise<void> => {
    const goals = await asSystem<{ goal: string }>(
      deps.pool,
      "SELECT g AS goal FROM community_tick_goals() g",
      [],
    );
    for (const { goal } of goals) {
      if (stopped) {
        break;
      }
      await settleOne(goal);
    }
  };

  const pay = async (): Promise<void> => {
    const totals = await payDueEvents(deps.pool, {
      budgetMs: COMMUNITY_PAY_BUDGET_MS,
      now: deps.now ?? Date.now,
      random,
      failed: (eventId, error) =>
        deps.log("error", { event: "community.pay_failed", eventId, code: codeOf(error) }),
      stopping: () => stopped,
    });
    if (totals.batches > 0) {
      deps.log("info", { event: "community.paid", paid: totals.paid, skipped: totals.skipped });
    }
  };

  const health = async (): Promise<void> => {
    const [row] = await asSystem<{ health: Health }>(
      deps.pool,
      "SELECT community_health() AS health",
      [],
    );
    if (row !== undefined) {
      reportHealth(deps.log, row.health);
    }
  };

  /** One step of a run: its failure is logged by name and SQLSTATE and never stops the others. */
  const step = async (failed: string, work: () => Promise<void>): Promise<void> => {
    try {
      await work();
    } catch (error) {
      deps.log("error", { event: failed, code: codeOf(error) });
    }
  };

  const run = async (): Promise<void> => {
    await step("community.tick_failed", settleAll);
    await step("community.pay_failed", pay);
    await step("community.health_failed", health);
  };

  const schedule = (): void => {
    const wait = Math.round(deps.intervalMs * (1 - JITTER + 2 * JITTER * random()));
    timer = setTimeout(() => {
      running = trackRun("community", run).finally(() => {
        running = undefined;
        if (!stopped) {
          schedule();
        }
      });
    }, wait);
    timer.unref();
  };

  schedule();
  return {
    stop: async () => {
      stopped = true;
      clearTimeout(timer);
      await running;
    },
  };
}
