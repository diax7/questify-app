import type { AuthedResult } from "#src/api/session.ts";

/** What is said before anybody has looked at a call: too slow, too early, too old an app, too many calls. */
const NOT_NOW = new Set([408, 425, 426, 429]);
/** The same by its code: a page that is not the API's, a first try that still runs, and the doors every call has to pass. */
const UNREAD = new Set([
  "unknown_error",
  "request_in_progress",
  "legal_acceptance_required",
  "event_unavailable",
]);

/** Whether an answer leaves open what became of a call: sent before with the same key, it may have been done. */
export const undecided = ({
  status,
  code,
}: Pick<Extract<AuthedResult, { kind: "error" }>, "status" | "code">): boolean =>
  status >= 500 || NOT_NOW.has(status) || UNREAD.has(code);
