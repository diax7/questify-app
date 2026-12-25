import type { ApiErrorEnvelope } from "@questify/shared";
import type { Pool, PoolClient } from "pg";
import { notFound } from "#src/auth/http-errors";
import { recordAudit } from "#src/audit/record";
import type { Caller } from "#src/auth/sign-in";
import { KINDS, evaluate, viewOf, type ItemView } from "#src/change-sets/review";
import type { RunContext } from "#src/change-sets/kinds";
import {
  claimSet,
  decideItem,
  finishSet,
  insertSet,
  listSets,
  readItems,
  readSet,
  releaseSet,
  type ItemRecord,
  type NewItem,
  type SetRecord,
  type SetStatus,
  type SetSummary,
} from "#src/change-sets/store";
import type { JsonObject, ItemOp, ItemTarget } from "#src/change-sets/store";
import { withConnection } from "#src/db/connection";
import { withRequestContext } from "#src/db/context";
import type { Actor } from "#src/events/events";
import type { ItemGuard } from "#src/quests/builder";
import type { BuilderEvent } from "#src/quests/store";
import type { RewardCodeKeyring } from "#src/rewards/codes";
import type { SettingsService } from "#src/settings/service";
import { teamSeat } from "#src/organizers/store";

/** The most items in a set, and the most open sets in an event (migration 0099). */
export const SET_LIMITS = { items: 100, open: 20, listed: 50 } as const;

export type ChangeSetDeps = Readonly<{
  pool: Pool;
  codeKey: RewardCodeKeyring;
  settings: Pick<SettingsService, "forEvent">;
  /** Whether this server has a photo bucket (T-301b), as the builder's routes are told. */
  photos?: boolean;
}>;

/** Why a change set call was refused; each maps to one HTTP answer. */
export type SetRefusal =
  | Readonly<{ kind: "not_found" }>
  | Readonly<{ kind: "event_closed" }>
  | Readonly<{ kind: "finished" }>
  | Readonly<{ kind: "busy" }>
  | Readonly<{ kind: "limit_reached"; limit: number }>
  | Readonly<{ kind: "invalid"; field: "itemIds" | "body" }>;

export type SetDone<T> = Readonly<{ kind: "done"; value: T }> | SetRefusal;

const done = <T>(value: T): SetDone<T> => ({ kind: "done", value });

/** An item as the caller proposes it. */
export type ProposedItem = Readonly<{
  op: ItemOp;
  target: ItemTarget;
  targetId: string | null;
  body: JsonObject;
}>;

export type SetView = SetRecord & Readonly<{ items: readonly ItemView[] }>;

/** What happened to one selected item. */
export type ItemResult = Readonly<{
  itemId: string;
  status: "applied" | "failed" | "stale";
  error: ApiErrorEnvelope | null;
}>;

export type ApplyOutcome = Readonly<{ status: SetStatus; results: readonly ItemResult[] }>;

const seatOf = (actor: Actor) => teamSeat(actor);

const isClosed = (event: BuilderEvent): boolean =>
  event.statusNow === "ended" || event.statusNow === "archived";

async function readEvent(
  client: PoolClient,
  actor: Actor,
  eventId: string,
  lock: boolean,
): Promise<BuilderEvent | undefined> {
  const { rows } = await client.query<{
    id: string;
    timezone: string;
    status_now: BuilderEvent["statusNow"];
  }>(
    `SELECT id, timezone, event_status_now(status, starts_at, ends_at) AS status_now
     FROM event WHERE organizer_id = $1 AND id = $2 AND organizer_id = app_organizer_id()
       AND in_event_scope(id, app_event_scope())${lock ? " FOR NO KEY UPDATE" : ""}`,
    [actor.organizerId, eventId],
  );
  const row = rows[0];
  return row === undefined
    ? undefined
    : { id: row.id, timezone: row.timezone, statusNow: row.status_now };
}

/**
 * The database's own refusals of migration 0099 as call refusals; undefined for any other error. An item body the
 * route let through by its text length but that is larger as jsonb (`pg_column_size`) is an invalid body, not a fault.
 */
function refusalOfError(error: unknown): SetRefusal | undefined {
  const { code, constraint } = error as { code?: string; constraint?: string };
  if (code === "CS429") {
    return { kind: "limit_reached", limit: SET_LIMITS.open };
  }
  if (code === "23514" && constraint === "change_set_item_body_check") {
    return { kind: "invalid", field: "body" };
  }
  return code === "CS409" ? { kind: "finished" } : undefined;
}

/**
 * Runs `work` on the path's event as the caller (not found outside their organizer and event limit), in one
 * transaction. `lock` takes the event the way a builder write does.
 */
export async function inEvent<T>(
  pool: Pool,
  actor: Actor,
  eventId: string,
  work: (client: PoolClient, event: BuilderEvent) => Promise<SetDone<T>>,
  lock = false,
): Promise<SetDone<T>> {
  try {
    return await withConnection(pool, (client) =>
      withRequestContext(client, seatOf(actor), async () => {
        const event = await readEvent(client, actor, eventId, lock);
        return event === undefined ? ({ kind: "not_found" } as const) : work(client, event);
      }),
    );
  } catch (error) {
    const refused = refusalOfError(error);
    if (refused === undefined) {
      throw error;
    }
    return refused;
  }
}

const auditSet = (
  client: PoolClient,
  actor: Actor,
  caller: Caller,
  entry: Readonly<{ action: string; eventId: string; after: Record<string, unknown> }>,
) =>
  recordAudit(client, {
    actor: { type: "staff", id: actor.staffUserId },
    action: entry.action,
    target: { type: "event", id: entry.eventId },
    organizerId: actor.organizerId,
    eventId: entry.eventId,
    after: entry.after,
    requestId: caller.requestId,
  });

/**
 * Makes a set from the proposed items (FR-1034): nothing is applied. An edit or a delete keeps the target's view as it
 * is now, so a later change to the target shows as stale; an item whose target is not there is kept as it is and
 * shows as invalid when the set is opened.
 */
export function createChangeSet(
  deps: ChangeSetDeps,
  actor: Actor,
  eventId: string,
  items: readonly ProposedItem[],
  caller: Caller,
): Promise<SetDone<SetSummary>> {
  return inEvent(
    deps.pool,
    actor,
    eventId,
    async (client, event) => {
      if (isClosed(event)) {
        return { kind: "event_closed" };
      }
      const prepared: NewItem[] = [];
      for (const item of items) {
        const seen =
          item.targetId === null
            ? undefined
            : await KINDS[item.target].read({ client, event }, item.targetId);
        prepared.push({ ...item, before: seen?.view ?? null });
      }
      const made = await insertSet(
        client,
        { organizerId: actor.organizerId, eventId, staffUserId: actor.staffUserId },
        prepared,
      );
      await auditSet(client, actor, caller, {
        action: "change_set.create",
        eventId,
        after: { changeSetId: made.id, items: prepared.length },
      });
      return done({ ...made, items: prepared.length, pending: prepared.length });
    },
    true,
  );
}

/** The event's sets, newest first (any state: a finished set is still read). */
export function listChangeSets(
  deps: ChangeSetDeps,
  actor: Actor,
  eventId: string,
): Promise<SetDone<SetSummary[]>> {
  return inEvent(deps.pool, actor, eventId, async (client) =>
    done(await listSets(client, eventId, SET_LIMITS.listed)),
  );
}

/**
 * One set with each item checked against the event now (FR-1034): invalid with its reason, stale, or ready, and what
 * it would change. Nothing is written; the builder refuses what only the database can see when the item is applied.
 */
export function readChangeSet(
  deps: ChangeSetDeps,
  actor: Actor,
  target: Readonly<{ eventId: string; setId: string }>,
): Promise<SetDone<SetView>> {
  return inEvent(deps.pool, actor, target.eventId, async (client, event) => {
    const set = await readSet(client, target.eventId, target.setId);
    if (set === undefined) {
      return { kind: "not_found" };
    }
    const views: ItemView[] = [];
    for (const item of await readItems(client, set.id)) {
      views.push(await viewOf({ client, event, photos: deps.photos === true }, item, set.status));
    }
    return done({ ...set, items: views });
  });
}

/** Records one item's decision in its own transaction. */
function decide(
  deps: ChangeSetDeps,
  actor: Actor,
  eventId: string,
  item: ItemRecord,
  decision: Readonly<{ status: ItemResult["status"]; error: ApiErrorEnvelope | null }>,
): Promise<SetDone<ItemResult>> {
  return inEvent(deps.pool, actor, eventId, async (client) => {
    await decideItem(client, item.id, decision);
    return done({ itemId: item.id, ...decision });
  });
}

/** An item that no longer passes once the event is locked: thrown so its transaction writes nothing. */
class ItemNotApplied extends Error {
  constructor(
    readonly status: "failed" | "stale",
    readonly problem: ApiErrorEnvelope | null,
  ) {
    super(`The change set item is ${status}.`);
  }
}

/**
 * The item's guard (ADR-800): with the event locked, as every builder write locks it, the target is checked again, so a
 * change that came in after the first check makes the item stale instead of being overwritten; and the item is decided
 * in the write's own transaction, so a crash cannot leave an applied item pending to be applied again. An item already
 * decided (an apply that outlived its claim) writes nothing.
 */
const guardOf = (item: ItemRecord): ItemGuard => ({
  async check(client, event) {
    const found = await evaluate({ client, event }, item, false);
    if (found.state !== "ready") {
      throw new ItemNotApplied(found.state === "stale" ? "stale" : "failed", found.problem);
    }
  },
  async applied(client) {
    if (!(await decideItem(client, item.id, { status: "applied", error: null }))) {
      throw new ItemNotApplied("stale", null);
    }
  },
});

/**
 * Applies one pending item: checked against the event now, then run through the builder's service with the caller's
 * own seat in its own transaction, which checks it again and records it. A target that changed since the set was made is
 * skipped as stale.
 */
async function applyOne(
  deps: ChangeSetDeps,
  context: Omit<RunContext, "guard">,
  item: ItemRecord,
): Promise<ItemResult> {
  const { actor, eventId } = context;
  const checked = await inEvent(deps.pool, actor, eventId, async (client, event) =>
    done(await evaluate({ client, event }, item, false)),
  );
  const found = checked.kind === "done" ? checked.value : undefined;
  const record = async (status: ItemResult["status"], error: ApiErrorEnvelope | null) => {
    const recorded = await decide(deps, actor, eventId, item, { status, error });
    return recorded.kind === "done" ? recorded.value : { itemId: item.id, status, error };
  };
  if (found === undefined) {
    return record("failed", notFound().envelope);
  }
  if (found.state === "invalid") {
    return record("failed", found.problem);
  }
  if (found.state === "stale") {
    return record("stale", null);
  }
  try {
    const guard = guardOf(item);
    const refusal = await KINDS[item.target].run({ ...context, guard }, item, found.input);
    return refusal === null
      ? { itemId: item.id, status: "applied", error: null }
      : await record("failed", refusal);
  } catch (error) {
    if (error instanceof ItemNotApplied) {
      return record(error.status, error.problem);
    }
    throw error;
  }
}

/**
 * Claims the open set for this apply and always lets go after `work`, even if the caller lost the event meanwhile; busy
 * when an apply or a close has it. A close that overtook an apply whose claim ran out stops it as finished: the item's
 * guard meets the closed set in the database (CS409) and that item's write rolls back.
 */
async function withSetClaim<T>(
  deps: ChangeSetDeps,
  actor: Actor,
  target: Readonly<{ eventId: string; setId: string }>,
  caller: Caller,
  work: () => Promise<SetDone<T>>,
): Promise<SetDone<T>> {
  const { eventId, setId } = target;
  const claimed = await inEvent(deps.pool, actor, eventId, async (client) => {
    const set = await readSet(client, eventId, setId, true);
    if (set === undefined) {
      return { kind: "not_found" };
    }
    if (set.status !== "open") {
      return { kind: "finished" };
    }
    const claim = await claimSet(client, set.id);
    return claim === null ? { kind: "busy" } : done(claim);
  });
  if (claimed.kind !== "done") {
    return claimed;
  }
  try {
    return await work();
  } catch (error) {
    const refused = refusalOfError(error);
    if (refused === undefined) {
      throw error;
    }
    return refused;
  } finally {
    await withConnection(deps.pool, (client) =>
      withRequestContext(client, seatOf(actor), () => releaseSet(client, setId, claimed.value)),
    ).catch((error: unknown) => {
      caller.log("change_set.unlock_failed", { setId, error: String(error) });
    });
  }
}

/** The selected items of an open set, in the set's order; a refusal when the set is finished or an id is not pending. */
async function selectedItems(
  deps: ChangeSetDeps,
  actor: Actor,
  target: Readonly<{ eventId: string; setId: string; itemIds: readonly string[] }>,
): Promise<SetDone<ItemRecord[]>> {
  return inEvent(deps.pool, actor, target.eventId, async (client, event) => {
    if (isClosed(event)) {
      return { kind: "event_closed" };
    }
    const set = await readSet(client, target.eventId, target.setId);
    if (set === undefined) {
      return { kind: "not_found" };
    }
    if (set.status !== "open") {
      return { kind: "finished" };
    }
    const pending = (await readItems(client, set.id)).filter((item) => item.status === "pending");
    const chosen = pending.filter((item) => target.itemIds.includes(item.id));
    return chosen.length === new Set(target.itemIds).size
      ? done(chosen)
      : { kind: "invalid", field: "itemIds" };
  });
}

/**
 * Applies the selected items of an open set (FR-1035), one after another, each through the builder's own service in
 * its own transaction: a refused item is `failed` with the builder's reason and the rest go on. Items not selected stay
 * pending. The set is `applied` when no item is left pending. Another apply or close of the same set meanwhile is
 * `busy`.
 */
export function applyChangeSet(
  deps: ChangeSetDeps,
  actor: Actor,
  target: Readonly<{ eventId: string; setId: string; itemIds: readonly string[] }>,
  caller: Caller,
): Promise<SetDone<ApplyOutcome>> {
  return withSetClaim(deps, actor, target, caller, async () => {
    const chosen = await selectedItems(deps, actor, target);
    if (chosen.kind !== "done") {
      return chosen;
    }
    const context = { ...deps, actor, caller, eventId: target.eventId };
    const results: ItemResult[] = [];
    for (const item of chosen.value) {
      results.push(await applyOne(deps, context, item));
    }
    return inEvent(deps.pool, actor, target.eventId, async (client) => {
      const left = (await readItems(client, target.setId)).some(
        (item) => item.status === "pending",
      );
      if (!left) {
        await finishSet(client, target.setId, "applied");
      }
      await auditSet(client, actor, caller, {
        action: "change_set.apply",
        eventId: target.eventId,
        after: {
          changeSetId: target.setId,
          applied: results.filter((one) => one.status === "applied").length,
          failed: results.filter((one) => one.status === "failed").length,
          stale: results.filter((one) => one.status === "stale").length,
        },
      });
      return done({ status: left ? ("open" as const) : ("applied" as const), results });
    });
  });
}

/** Closes an open set without applying what is still pending (FR-1035): the event stays as it is. */
export function closeChangeSet(
  deps: ChangeSetDeps,
  actor: Actor,
  target: Readonly<{ eventId: string; setId: string }>,
  caller: Caller,
): Promise<SetDone<Readonly<{ status: "closed" }>>> {
  return inEvent(deps.pool, actor, target.eventId, async (client) => {
    const set = await readSet(client, target.eventId, target.setId, true);
    if (set === undefined) {
      return { kind: "not_found" };
    }
    if (set.status !== "open") {
      return { kind: "finished" };
    }
    if ((await claimSet(client, set.id)) === null) {
      return { kind: "busy" };
    }
    await finishSet(client, set.id, "closed");
    await auditSet(client, actor, caller, {
      action: "change_set.close",
      eventId: target.eventId,
      after: { changeSetId: set.id },
    });
    return done({ status: "closed" as const });
  });
}
