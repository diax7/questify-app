import type { Membership, Suspension } from "#src/lib/staff-api.ts";

/**
 * Whether the API refuses every change of this person here, so no page offers one: the organizer or the event is
 * suspended (ADR-406), its documents wait for the owner (ADR-446), or a Questify admin came only to look (T-712). One who
 * came to help goes on working in a suspended event (Q-377).
 */
export function isReadOnly(
  { suspension, legalPending, support }: Membership,
  event?: Readonly<{ id: string; suspension: Suspension | null }>,
): boolean {
  if (support !== undefined) {
    return support.some(
      ({ eventId, kind }) => kind === "view" && (event === undefined || eventId === event.id),
    );
  }
  const shut = suspension ?? event?.suspension ?? null;
  return shut !== null || legalPending.length > 0;
}

/**
 * The API's refusals that say that what stands around the page is older than the event: nothing can be changed here any
 * more, or the event has started since, and a change that players see at once is asked about first.
 */
const MOVED_ON: ReadonlySet<string | undefined> = new Set([
  "event_suspended",
  "organizer_suspended",
  "organizer_acceptance_required",
  "support_view_only",
  "confirm_required",
]);

export const saysMovedOn = (code: string | undefined): boolean => MOVED_ON.has(code);
