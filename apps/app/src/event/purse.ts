import { perEvent } from "#src/event/per-event.ts";

/**
 * What a player can spend in each event, as the server last said it, so the header shows the same number on every tab
 * (ADR-844). An event whose shop is off or closed has none: its balance is noted as `null`.
 */
export const {
  note: noteBalance,
  asks: asksBalance,
  recall: recallBalance,
  of: balanceOf,
  use: useBalance,
  empty: emptyPurses,
} = perEvent<number>();

/**
 * What a purchase, or one that was given back, has left. It brings a purse up to date and never makes one: an event whose
 * shop is off or closed has none, and such an answer does not say so.
 */
export function settleBalance(eventId: string, balance: number): void {
  if (balanceOf(eventId) !== null) noteBalance(eventId, balance);
}
