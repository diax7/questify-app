import type { Session } from "#src/api/session.ts";
import type { LocalizedText } from "@questify/shared";
import type { MyEvent } from "#src/event/launch.ts";

/** What came of leaving. `refused` carries the server's own words, such as for a membership that was suspended. */
export type LeaveOutcome =
  | Readonly<{ kind: "left" }>
  | Readonly<{ kind: "refused"; message: LocalizedText }>
  | Readonly<{ kind: "failed" }>;

/**
 * Leaves an event (FR-1703). A second press gets the same answer, and an event the player is not in, as after leaving it
 * on another phone, counts as left.
 */
export async function leaveEvent(
  session: Pick<Session, "request">,
  eventId: string,
): Promise<LeaveOutcome> {
  const answer = await session.request({ method: "POST", path: `/v1/events/${eventId}/leave` });
  if (answer.kind === "ok") return { kind: "left" };
  if (answer.kind !== "error") return { kind: "failed" };
  if (answer.status === 404) return { kind: "left" };
  return answer.status === 409 && answer.message !== null
    ? { kind: "refused", message: answer.message }
    : { kind: "failed" };
}

const OVER = ["ended", "archived"];

/**
 * Whether the profile offers to leave: only somebody who plays in it, and not after its end, when nothing is left to stop
 * and leaving would only take their story of it away.
 */
export const canLeave = (event: Pick<MyEvent, "status" | "statusNow"> | undefined): boolean =>
  event !== undefined && event.status === "active" && !OVER.includes(event.statusNow);
