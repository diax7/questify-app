import type { Pool } from "pg";
import { asTeam, type CommunityDeps, type CommunityDone } from "#src/community/goals";
import { asSystem, fromAnywhere } from "#src/db/sweep";
import type { OrganizerContext } from "#src/organizers/store";

/** Rows one batch pays (ADR-223). */
export const BATCH_SIZE = 500;
/** The most events one run of the tick lists. Its time is the real limit; this only keeps the list short. */
const LIST_SIZE = 1000;
/** How long the owner's "Settle and pay now" pays before it answers `paying` (ADR-226). */
export const SETTLE_PAY_BUDGET_MS = 20_000;

export type PayTotals = Readonly<{ batches: number; paid: number; skipped: number }>;

type BatchRow = { step_id: string; paid: number; skipped: number };

/** Whether to go on, asked before each batch, and who hears of each one paid. */
type Paying = Readonly<{ more: () => boolean; paid: (batch: BatchRow) => void }>;

/**
 * Pays one event's due community rewards in batches, each its own transaction in the system context (no identity, so
 * the payer's CS403 passes), until nothing is due or `more` says stop. A failed batch rolls back whole and stays due;
 * its error reaches the caller.
 */
async function payEvent(pool: Pool, eventId: string, paying: Paying): Promise<void> {
  while (paying.more()) {
    const [batch] = await asSystem<BatchRow>(pool, "SELECT * FROM pay_community_batch($1, $2)", [
      BATCH_SIZE,
      eventId,
    ]);
    if (batch === undefined) {
      return;
    }
    paying.paid(batch);
  }
}

/**
 * Pays what is due on the platform, event by event, for up to `budgetMs` or until the server stops. An event that cannot
 * be paid is reported, keeps what it owes for the next run and holds up no other (ADR-849). Answers what was paid.
 */
export async function payDueEvents(
  pool: Pool,
  run: Readonly<{
    budgetMs: number;
    now: () => number;
    /** Where in the list of events the run begins. */
    random: () => number;
    failed: (eventId: string, error: unknown) => void;
    stopping: () => boolean;
  }>,
): Promise<PayTotals> {
  const until = run.now() + run.budgetMs;
  const more = () => !run.stopping() && run.now() < until;
  let totals = { batches: 0, paid: 0, skipped: 0 };
  const paid = (batch: BatchRow): void => {
    totals = {
      batches: totals.batches + 1,
      paid: totals.paid + Number(batch.paid),
      skipped: totals.skipped + Number(batch.skipped),
    };
  };
  const due = await asSystem<{ id: string }>(pool, "SELECT community_due_events($1) AS id", [
    LIST_SIZE,
  ]);
  for (const { id } of fromAnywhere(due, run.random)) {
    if (!more()) {
      break;
    }
    try {
      await payEvent(pool, id, { more, paid });
    } catch (error) {
      run.failed(id, error);
    }
  }
  return totals;
}

/** Where an event's community rewards stand after the owner's settle. */
export type SettleAnswer = Readonly<{
  /** `paid` once nothing is due; `paying` asks the dashboard to call again. */
  status: "paid" | "paying";
  /** Goals not final yet (still running, or none of them ended). */
  goals: number;
  due: number;
}>;

/**
 * The owner's "Settle and pay now" (ADR-226, CTO 5): settles every goal of the event whose window ended up to the
 * oldest open transaction (`settling` while one from a window is open), then pays the event's due rewards for up to
 * 20 s in the system context (the owner's identity is cleared for the payer, CTO 8), and answers what is left.
 */
export async function settleAndPay(
  deps: CommunityDeps,
  context: OrganizerContext,
  request: Readonly<{ eventId: string; requestId: string }>,
  budgetMs = SETTLE_PAY_BUDGET_MS,
): Promise<CommunityDone<SettleAnswer>> {
  const settled = await asTeam(deps, context, async (client) => {
    await client.query("SELECT settle_community($1, $2)", [request.eventId, request.requestId]);
    return null;
  });
  if (settled.kind !== "done") {
    return settled;
  }
  const until = Date.now() + budgetMs;
  await payEvent(deps.pool, request.eventId, {
    more: () => Date.now() < until,
    paid: () => undefined,
  });
  const left = await asTeam(deps, context, async (client) => {
    const { rows } = await client.query<{ goals: string; due: string }>(
      "SELECT * FROM community_paying($1)",
      [request.eventId],
    );
    return { goals: Number(rows[0]?.goals ?? 0), due: Number(rows[0]?.due ?? 0) };
  });
  if (left.kind !== "done") {
    return left;
  }
  return {
    kind: "done",
    value: { status: left.value.due === 0 ? "paid" : "paying", ...left.value },
  };
}
