import { eventDayOf, MESSAGES, type LocalizedText } from "@questify/shared";
import type { AuthedResult } from "#src/api/session.ts";
import type { Me, PlayerState } from "#src/auth/player-state.ts";

/** The player once signed in and read; nothing while loading, signed out, or before the profile arrived. */
export const signedInMe = (state: PlayerState): Me | undefined =>
  state.status === "signed_in" ? state.me : undefined;

/** Whether the server lets this player change their name now. */
export const nameChangeAllowed = (me: Me): boolean => me.usernameChange?.allowed === true;

const DAY_MS = 86_400_000;

/** The day from which the name can be changed again, where this phone is; null when nobody can say. */
export function nameOpensOn(me: Me, timeZone: string): string | null {
  const next = me.usernameChange?.nextChangeAt ?? null;
  return next === null ? null : eventDayOf(new Date(next), timeZone, 0);
}

/** The same day for a name that is saved now, so it is known before; null when the server does not say how long one stays. */
export function nameWouldOpenOn(me: Me, timeZone: string, now = Date.now()): string | null {
  const days = me.usernameChange?.days;
  return days === undefined ? null : eventDayOf(new Date(now + days * DAY_MS), timeZone, 0);
}

/** Save stays off while a save runs, while the name is locked, unchanged or blank. */
export function saveDisabled(
  input: Readonly<{ busy: boolean; allowed: boolean; username: string; current: string }>,
): boolean {
  return (
    input.busy || !input.allowed || input.username === input.current || input.username.trim() === ""
  );
}

/** What the box says under a refused save: the API's own words when it gave them. */
export function saveProblem(answer: AuthedResult): LocalizedText {
  return answer.kind === "error" && answer.message !== null
    ? answer.message
    : MESSAGES["profile.saveFailed"];
}
