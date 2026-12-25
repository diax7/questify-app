import type { Client, Pool, PoolClient } from "pg";
import { connectionTroubleOf } from "#src/db/trouble";

/**
 * Listens to a pool and to every connection it opens. The pool takes its own listener off a connection it lends out,
 * and an `error` event nobody listens to ends the process: one restart of the database, or one session it ended, would
 * stop the API for everybody (ADR-846). A request that was using the connection gets the error from its own statement;
 * `lost` is told, once and with a short code only, of each one that broke while no statement was waiting on it.
 */
export function guardPool(pool: Pool, lost: (code: string) => void): Pool {
  // An idle connection's error reaches the pool as well; its own listener below has already told it.
  pool.on("error", () => undefined);
  pool.on("connect", (client) => {
    let told = false;
    client.on("error", (error: Error) => {
      if (told) {
        return;
      }
      told = true;
      lost(connectionTroubleOf(error) ?? "unknown");
    });
  });
  return pool;
}

/** The status of a connection with no transaction open. */
const IDLE = "I";

/**
 * Whether the connection still has a transaction open. The next borrower's BEGIN would run inside it, and its COMMIT
 * would commit this request's work too. (Test doubles do not keep a status.)
 */
function leftOpen(client: PoolClient): boolean {
  const status = (client as Partial<PoolClient>).getTransactionStatus?.();
  return status !== undefined && status !== null && status !== IDLE;
}

/**
 * Gives a connection back to its pool. One that had connection trouble, or still has a transaction open, is destroyed
 * and never lent out again (ADR-846); PostgreSQL then rolls back whatever it had not committed.
 */
export function giveBack(client: PoolClient, error?: unknown): void {
  if (connectionTroubleOf(error) !== undefined) {
    client.release(error as Error);
  } else if (leftOpen(client)) {
    client.release(new Error("The connection still had a transaction open."));
  } else {
    client.release();
  }
}

/**
 * Borrows one connection from the pool for `work` and always gives it back. Services own the connection and the
 * transaction; the store functions they call take the client and never open their own (docs/ARCHITECTURE.md).
 */
export async function withConnection<T>(
  pool: Pool,
  work: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  let failure: unknown;
  try {
    return await work(client);
  } catch (error) {
    failure = error;
    throw error;
  } finally {
    giveBack(client, failure);
  }
}

/**
 * Rolls back the transaction that failed with `reason`. A connection in trouble is sent nothing more: the ROLLBACK
 * would wait behind a statement that never answered. When the ROLLBACK itself fails, the caller still sees `reason`,
 * and `giveBack` destroys the connection.
 */
export async function rollBack(client: Client | PoolClient, reason: unknown): Promise<void> {
  if (connectionTroubleOf(reason) !== undefined) {
    return;
  }
  try {
    await client.query("ROLLBACK");
  } catch {
    // The reason the transaction failed matters more than why it could not be rolled back.
  }
}

/**
 * Sets transaction-local settings (the row-level-security context) in one round trip. Each setting lasts until the
 * transaction ends, so nothing carries over to the next request on the same connection.
 */
export async function setLocalSettings(
  client: Client | PoolClient,
  entries: ReadonlyArray<readonly [name: string, value: string]>,
): Promise<void> {
  await client.query(
    "SELECT set_config(name, value, true) FROM unnest($1::text[], $2::text[]) AS setting(name, value)",
    [entries.map(([name]) => name), entries.map(([, value]) => value)],
  );
}
