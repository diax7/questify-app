import type { Pool, PoolClient } from "pg";
import type { AuthKeys } from "#src/auth/keys";
import { BUCKETS, countRecent, record, tryLock } from "#src/auth/throttle";
import { withConnection } from "#src/db/connection";
import { withRequestContext } from "#src/db/context";
import { checkOrganizerName, type NameCheck } from "#src/organizers/naming";
import { teamSeat, type OrganizerContext } from "#src/organizers/store";

/**
 * A new name reaches players at once, so an organizer changes it at most five times in a day (plan section 7). A name
 * that does not change is not counted.
 */
export const ORGANIZER_RENAMES = { max: 5, windowSeconds: 86_400 } as const;

export type RenameDeps = Readonly<{ pool: Pool; keys: Pick<AuthKeys, "organizerKey"> }>;

export type RenameResult =
  | Readonly<{ kind: "named"; name: string }>
  | Readonly<{ kind: "invalid_name"; reason: Extract<NameCheck, { ok: false }>["reason"] }>
  | Readonly<{ kind: "owner_only" | "suspended" }>
  | Readonly<{ kind: "throttled"; retryAfterSeconds: number }>;

/** The database's own refusals, reached only when the owner's seat changed after the scope's hook had read it. */
const REFUSED: ReadonlyMap<unknown, RenameResult> = new Map([
  ["QE403", { kind: "owner_only" }],
  ["ES423", { kind: "suspended" }],
]);

/** Counts one real change against the organizer's day, or answers how long to wait. Undone with the transaction. */
async function countRename(client: PoolClient, key: Buffer): Promise<RenameResult | undefined> {
  if (!(await tryLock(client, key, BUCKETS.organizerRename))) {
    return { kind: "throttled", retryAfterSeconds: 1 };
  }
  const today = await countRecent(
    client,
    BUCKETS.organizerRename,
    key,
    ORGANIZER_RENAMES.windowSeconds,
  );
  if (today.count >= ORGANIZER_RENAMES.max) {
    return { kind: "throttled", retryAfterSeconds: today.retryAfterSeconds };
  }
  await record(client, BUCKETS.organizerRename, key);
  return undefined;
}

/**
 * The owner's new name for the organizer, checked by the same rule as at sign-up, and written and audited by
 * `organizer_rename` (migration 0223), which asks again that the caller owns the organizer of their own seat.
 */
export async function renameOrganizer(
  deps: RenameDeps,
  context: OrganizerContext,
  raw: string,
  requestId: string,
): Promise<RenameResult> {
  const checked = checkOrganizerName(raw);
  if (!checked.ok) {
    return { kind: "invalid_name", reason: checked.reason };
  }
  const { name } = checked;
  try {
    return await withConnection(deps.pool, (client) =>
      withRequestContext(client, teamSeat(context), async () => {
        const { rows } = await client.query<{ name: string }>(
          "SELECT name FROM organizer WHERE id = $1",
          [context.organizerId],
        );
        if (rows[0]?.name === name) {
          return { kind: "named", name } as const;
        }
        const held = await countRename(client, deps.keys.organizerKey(context.organizerId));
        if (held !== undefined) {
          return held;
        }
        await client.query("SELECT organizer_rename($1, $2, $3)", [
          context.organizerId,
          name,
          requestId,
        ]);
        return { kind: "named", name } as const;
      }),
    );
  } catch (error) {
    const refused = REFUSED.get((error as { code?: unknown }).code);
    if (refused === undefined) {
      throw error;
    }
    return refused;
  }
}
