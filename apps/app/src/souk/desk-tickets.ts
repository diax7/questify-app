import type { DeskItemNow, DeskSaleNow } from "#src/event/shop-api.ts";

/** What the desk holds for a player: a prize that is theirs to collect, or one it sells them there. */
export type Held =
  | Readonly<{ from: "pass"; item: DeskItemNow }>
  | Readonly<{ from: "sale"; item: DeskSaleNow }>;

/** What lies under My QR, for as long as the page is open. */
export type DeskTicket = Held &
  Readonly<{
    /**
     * "here" while the desk holds it, "left" once the desk no longer lists it and nobody knows why yet, and "taken" when the
     * server said that it changed hands.
     */
    state: "here" | "left" | "taken";
  }>;

/**
 * The tickets after a new answer. One that is no longer in it stays until it is known what became of it, and one that was
 * taken stays taken.
 */
export function withHeld(
  tickets: readonly DeskTicket[],
  held: readonly Held[],
): readonly DeskTicket[] {
  const known = tickets.map((ticket): DeskTicket => {
    if (ticket.state === "taken") return ticket;
    const now = held.find(({ item }) => item.id === ticket.item.id);
    return now === undefined ? { ...ticket, state: "left" } : { ...now, state: "here" };
  });
  const fresh = held
    .filter(({ item }) => tickets.every((ticket) => ticket.item.id !== item.id))
    .map((now): DeskTicket => ({ ...now, state: "here" }));
  return [...known, ...fresh];
}

/** Whether a ticket still waits for its end on the page. */
export const isOpen = (tickets: readonly DeskTicket[], id: string): boolean =>
  tickets.some(({ item, state }) => item.id === id && state !== "taken");

/** The tickets once it is known what became of one: torn when it was taken, and gone when it only waits again. */
export const withEnd = (
  tickets: readonly DeskTicket[],
  id: string,
  taken: boolean,
): readonly DeskTicket[] =>
  taken
    ? tickets.map((ticket) => (ticket.item.id === id ? { ...ticket, state: "taken" } : ticket))
    : tickets.filter(({ item }) => item.id !== id);
