/** A team member's view of a Draft or Scheduled event is a rehearsal (operators use the same screens, ADR-080). */
export const isRehearsalStatus = (statusNow: string | undefined): boolean =>
  statusNow === "draft" || statusNow === "scheduled";

/** Whether this player can play now: the event is live, or they rehearse it, which plays the same (ADR-159). */
export const isOn = ({
  statusNow,
  rehearsal,
}: Readonly<{ statusNow: string; rehearsal: boolean }>): boolean =>
  rehearsal || statusNow === "live";
