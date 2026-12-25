/**
 * PostgreSQL's codes for a connection that failed or was ended, or could not be opened: a connection exception (class
 * 08, but not 08P01, which is a mistake in our own statement), the server stopping, restarting or ending the session
 * (57P01, 57P02, 57P03, 57P05), a transaction left open too long (25P03, 25P04) and no connection left (53300).
 */
const LOST_CONNECTION = /^(08(?!P01)[0-9A-Z]{3}|57P0[1235]|25P0[34]|53300)$/;

/** Node's codes for a server that cannot be reached, or a connection that was cut. */
const NETWORK_ERRORS: ReadonlySet<string> = new Set([
  "EAI_AGAIN",
  "ECONNABORTED",
  "ECONNREFUSED",
  "ECONNRESET",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "ENOTFOUND",
  "EPIPE",
  "ETIMEDOUT",
]);

/**
 * `pg` and `pg-pool` raise these with a message and no code, so the message is all there is to know them by. The unit
 * test looks each one up in the installed driver, so an update that rewords one fails there and not at an event.
 */
export const DRIVER_MESSAGES: ReadonlyMap<string, string> = new Map([
  ["timeout exceeded when trying to connect", "pool_full"],
  ["Cannot use a pool after calling end on the pool", "pool_closed"],
  ["Connection terminated due to connection timeout", "connect_timeout"],
  ["timeout expired", "connect_timeout"],
  ["Query read timeout", "read_timeout"],
  ["Connection terminated unexpectedly", "connection_lost"],
  ["Connection terminated", "connection_lost"],
  ["Client has encountered a connection error and is not queryable", "connection_lost"],
  ["Client was closed and is not queryable", "connection_lost"],
]);

/**
 * What went wrong with the database connection, as a short code for the logs, or undefined when the error is not about
 * the connection. After such an error nobody can say what state the connection is in: it is never used again, and the
 * caller is told to try again.
 */
export function connectionTroubleOf(error: unknown): string | undefined {
  if (!(error instanceof Error)) {
    return undefined;
  }
  const { code } = error as { code?: unknown };
  if (typeof code === "string") {
    return LOST_CONNECTION.test(code) || NETWORK_ERRORS.has(code) ? code : undefined;
  }
  return DRIVER_MESSAGES.get(error.message);
}
