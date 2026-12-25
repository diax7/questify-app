import { perEvent } from "#src/event/per-event.ts";

/**
 * What a player can spend in each event, as the server last said it, so the header shows the same number on every tab
 * (ADR-844). An event whose shop is off or closed has none: its balance is noted as `null`.
 */
export const {
  note: noteBalance,
  asks: asksBalance,
  of: balanceOf,
  use: useBalance,
  empty: emptyPurses,
} = perEvent<number>();
