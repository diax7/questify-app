import { isRecord } from "#src/lib/is-record.ts";

const wholeSeconds = (seconds: unknown): number | null =>
  typeof seconds === "number" && Number.isFinite(seconds) && seconds > 0
    ? Math.ceil(seconds)
    : null;

/** The wait an answer of "too many" names in its body, in whole seconds; null when it names none. */
export function waitIn(body: unknown): number | null {
  const details = isRecord(body) ? body["details"] : undefined;
  return wholeSeconds(isRecord(details) ? details["retryAfterSeconds"] : undefined);
}

/** The same for an answer read on the server, where its header counts too. */
export async function waitOf(response: Response): Promise<number | null> {
  const body: unknown = await response.json().catch(() => undefined);
  return waitIn(body) ?? wholeSeconds(Number(response.headers.get("retry-after") ?? Number.NaN));
}

/** The answer without the wait it names, for the words beside a button that counts it down. */
export const withoutWait = (body: unknown): unknown =>
  waitIn(body) === null ? body : { ...(body as object), details: {} };
