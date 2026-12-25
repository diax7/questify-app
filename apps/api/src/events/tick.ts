import type { Pool } from "pg";
import { purgeOldAttempts, purgeStaffSignIn } from "#src/auth/old-rows";
import { withConnection } from "#src/db/connection";
import { withRequestContext } from "#src/db/context";
import { trackRun } from "#src/telemetry/runs";
import { closeDueRounds } from "#src/plays/games";
import { sweepNameFlags } from "#src/join/name-recheck";
import { finishDueQuizzes } from "#src/plays/quizzes";
import type { SweepRun } from "#src/db/sweep";
import { wipeDueRehearsals } from "#src/rehearsal/service";
import { expireReservations } from "#src/rewards/shop";
import { purgeEndedTickets } from "#src/tickets/tickets";

export type LifecycleTickDeps = Readonly<{
  pool: Pool;
  intervalMs: number;
  log: (level: "info" | "error", fields: Record<string, unknown>) => void;
  /** Spreads several API instances apart, in time and over what is due; replaced in tests. */
  random?: () => number;
}>;

export type LifecycleTick = Readonly<{
  /** Stops the timer and waits for a run in progress. */
  stop: () => Promise<void>;
}>;

/** Each wait is the interval, give or take a fifth, so instances started together drift apart. */
const JITTER = 0.2;

/** One step of a run: what it logs when it fails, what it logs with its count when it did something, and the work. */
type Step = Readonly<{
  failed: string;
  done: string;
  work: (pool: Pool, run: SweepRun) => Promise<number>;
  /** Left out of the runs in this time after it last worked. In every run without it. */
  restMs?: number;
}>;

/** How long the steps that only tidy up rest: what they remove is a day old or more. */
const TIDY_REST_MS = 10 * 60 * 1000;

/** One call of a database function in its own transaction with no context; answers the count it returns. */
const counted =
  (sql: string) =>
  (pool: Pool): Promise<number> =>
    withConnection(pool, (client) =>
      withRequestContext(client, {}, async () => {
        const { rows } = await client.query<{ count: number }>(sql);
        return rows[0]?.count ?? 0;
      }),
    );

/**
 * A run's steps, in order. The lifecycle moves events by time (FR-1608); the App Review demo event's end rolls ahead
 * and a review window past its end closes (T-710, ADR-567); the go-live wipe of rehearsal data follows the
 * events that went live (ADR-160); reservations whose pickup time passed are returned (FR-508); quizzes left open past
 * their close pay what they earned (ADR-193); mini-game rounds past their window count as played (ADR-213; these four
 * go on past one that fails and stop early for a shutdown, ADR-849); help-desk
 * tickets go 90 days after the later of their event's end and their sending (Q-210); handled content reports go 180
 * days after handling (T-705b); a live cheers moment's total takes in its settled cheers, so the big screen counts only
 * the newest (migration 0207); a moment's cheers go 3 days after it ended, one event and 5,000 a run (T-509,
 * ADR-737); owner email changes past their hour expire and closed ones lose their addresses after 180 days, finished
 * team alerts go after 30 (T-701b); the stored name answers are checked again after a word-list change, pages for up to
 * about 2 s a run (ADR-817); every ten minutes staff sessions, codes, reset links and unfinished sign-ups past their time
 * and the attempts counted more than a day ago are removed (ADR-850), and the guest lists of events that ended
 * `guestListDays` days ago, 10,000 entries a run (ADR-859); last, ended events whose holds, tickets and results are
 * settled are archived (T-411, ADR-337 (5)), after the steps that settle them.
 */
const STEPS: readonly Step[] = [
  {
    failed: "event.lifecycle_failed",
    done: "event.lifecycle_moved",
    work: counted("SELECT advance_event_lifecycle() AS count"),
  },
  {
    failed: "review_demo.tick_failed",
    done: "review_demo.ticked",
    work: counted("SELECT review_demo_tick() AS count"),
  },
  {
    failed: "event.rehearsal_wipe_failed",
    done: "event.rehearsals_wiped",
    work: wipeDueRehearsals,
  },
  { failed: "reward.expiry_failed", done: "reward.reservations_expired", work: expireReservations },
  {
    failed: "quiz.sweep_failed",
    done: "quiz.attempts_finished",
    work: finishDueQuizzes,
  },
  {
    failed: "game.sweep_failed",
    done: "game.rounds_closed",
    work: closeDueRounds,
  },
  {
    failed: "ticket.purge_failed",
    done: "ticket.purged",
    work: (pool) => purgeEndedTickets({ pool }),
  },
  {
    failed: "report.purge_failed",
    done: "report.purged",
    work: counted("SELECT purge_handled_reports(1000) AS count"),
  },
  {
    failed: "cheers.count_failed",
    done: "cheers.counted",
    work: counted("SELECT cheers_add_up() AS count"),
  },
  {
    failed: "cheers.purge_failed",
    done: "cheers.purged",
    work: counted("SELECT cheers_purge(5000) AS count"),
  },
  {
    failed: "owner_email.purge_failed",
    done: "owner_email.purged",
    work: counted("SELECT owner_email_purge(1000) AS count"),
  },
  {
    failed: "join.name_recheck_failed",
    done: "join.names_rechecked",
    work: (pool) => sweepNameFlags(pool),
  },
  {
    failed: "staff.sweep_failed",
    done: "staff.swept",
    work: purgeStaffSignIn,
    restMs: TIDY_REST_MS,
  },
  {
    failed: "limits.sweep_failed",
    done: "limits.swept",
    work: purgeOldAttempts,
    restMs: TIDY_REST_MS,
  },
  {
    failed: "guests.purge_failed",
    done: "guests.purged",
    work: counted("SELECT purge_guest_lists(10000) AS count"),
    restMs: TIDY_REST_MS,
  },
  {
    failed: "event.archive_failed",
    done: "event.archived",
    work: counted("SELECT archive_ended_events() AS count"),
  },
];

/**
 * Runs the lifecycle steps every interval, each in its own transactions with no organizer context. A step's failure is
 * logged by name and SQLSTATE (no personal data) and never stops the others or the server; the next run tries again.
 * Several instances running at once are harmless: every step is row-locked and idempotent.
 */
export function startLifecycleTick(deps: LifecycleTickDeps): LifecycleTick {
  const random = deps.random ?? Math.random;
  let timer: NodeJS.Timeout | undefined;
  let running: Promise<void> | undefined;
  let stopped = false;
  const worked = new Map<Step, number>();

  const rests = (step: Step): boolean =>
    step.restMs !== undefined && Date.now() - (worked.get(step) ?? -Infinity) < step.restMs;

  const run = async (): Promise<void> => {
    for (const step of STEPS) {
      if (rests(step)) {
        continue;
      }
      const failed = (error: unknown): void =>
        deps.log("error", {
          event: step.failed,
          reason: error instanceof Error ? error.name : "unknown",
          code: (error as { code?: unknown } | undefined)?.code ?? null,
        });
      try {
        const count = await step.work(deps.pool, { failed, stopping: () => stopped, random });
        worked.set(step, Date.now());
        if (count > 0) {
          deps.log("info", { event: step.done, count });
        }
      } catch (error) {
        failed(error);
      }
    }
  };

  const schedule = (): void => {
    const wait = Math.round(deps.intervalMs * (1 - JITTER + 2 * JITTER * random()));
    timer = setTimeout(() => {
      running = trackRun("lifecycle", run).finally(() => {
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
