import type { Pool } from "pg";
import { sweepRetention } from "#src/auth/staff-store";
import { sweepThrottle } from "#src/auth/throttle";
import { withConnection } from "#src/db/connection";
import { withRequestContext } from "#src/db/context";

/** Attempts deleted in one transaction, and about how long one run goes on; the next run takes the rest (ADR-850). */
export const OLD_ATTEMPTS_PART = 10_000;
export const OLD_ATTEMPTS_BUDGET_MS = 3000;

/**
 * Staff sessions, sign-in challenges, reset links and unfinished sign-ups past their time, and the emails of expired
 * operator invites.
 */
export const purgeStaffSignIn = (pool: Pool): Promise<number> =>
  withConnection(pool, (client) => withRequestContext(client, {}, () => sweepRetention(client)));

/**
 * The counted attempts no limit looks at any more, a part at a time until none is left, the time is used up or the
 * server stops. Answers how many went.
 */
export async function purgeOldAttempts(
  pool: Pool,
  { stopping }: Readonly<{ stopping: () => boolean }>,
): Promise<number> {
  const until = Date.now() + OLD_ATTEMPTS_BUDGET_MS;
  let removed = 0;
  let part: number;
  do {
    part = await withConnection(pool, (client) =>
      withRequestContext(client, {}, () => sweepThrottle(client, OLD_ATTEMPTS_PART)),
    );
    removed += part;
  } while (part === OLD_ATTEMPTS_PART && !stopping() && Date.now() < until);
  return removed;
}
