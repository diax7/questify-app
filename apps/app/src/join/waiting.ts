import { randomUuid } from "#src/api/uuid.ts";
import type { Consent } from "#src/join/join-api.ts";

type Held = Readonly<{
  ticket: string;
  /** The card it was tapped on. */
  place: string;
  consent: Consent;
  /** Until when the card may take it; null while the sign-in is still open. */
  until: number | null;
}>;

/** How long a finished sign-in's join waits for its card, which opens right after it. */
const FRESH_MS = 120_000;

/**
 * The join a person tapped before signing in (ADR-089). It waits here, in memory only: nothing of it stands in a route or
 * on the device, so a later launch cannot join on its own. The sign-in opened for it carries its ticket: a finished
 * sign-in releases it and the card takes it, once; a sign-in that is left forgets it.
 */
export function createWaiting(now: () => number = Date.now, ticketOf: () => string = randomUuid) {
  let held: Held | undefined;
  return {
    /** Keeps the join of a card, in place of any other, and gives the ticket for the sign-in. */
    hold: (place: string, consent: Consent): string => {
      held = { ticket: ticketOf(), place, consent, until: null };
      return held.ticket;
    },
    /** The sign-in with this ticket went through. */
    release: (ticket: unknown): void => {
      if (held !== undefined && held.ticket === ticket) held = { ...held, until: now() + FRESH_MS };
    },
    /** The sign-in with this ticket was left. After a finished one there is nothing to forget: its join is the card's. */
    forget: (ticket: unknown): void => {
      if (held !== undefined && held.ticket === ticket && held.until === null) held = undefined;
    },
    /** The released join of this card, handed over exactly once. */
    take: (place: string): Consent | undefined => {
      if (held === undefined || held.until === null || held.place !== place) return undefined;
      const { consent, until } = held;
      held = undefined;
      return until > now() ? consent : undefined;
    },
  };
}

export const waiting = createWaiting();
