import type { DeskHandover, DeskItemNow, DeskSaleNow, SaidClock } from "#src/event/shop-api.ts";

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

/**
 * Until when the desk has ready what the player came to collect, by the first of them to run out; null for nothing there.
 * What it holds out has an end of its own, which is the question's.
 */
export function readyUntil(tickets: readonly DeskTicket[]): string | null {
  const ends = tickets.flatMap(({ from, item, state }) =>
    from === "pass" && state === "here" && item.state === "collecting" && item.until !== null
      ? [item.until]
      : [],
  );
  return ends.reduce<string | null>(
    (first, end) => (first === null || Date.parse(end) < Date.parse(first) ? end : first),
    null,
  );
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

/** What lay there at one moment: each thing with the end of its offer, or without one where it only lay ready. */
export type Lay = ReadonlyMap<string, string | null | undefined>;

const offerEnd = (held: Held): string | null | undefined =>
  held.from === "sale" || held.item.state === "offered" ? held.item.until : undefined;

export const layOf = (tickets: readonly DeskTicket[]): Lay =>
  new Map(tickets.map((ticket) => [ticket.item.id, offerEnd(ticket)]));

/**
 * What the desk has brought since: another thing, or the same prize held out once more. A reservation keeps its id, so only
 * the end of its offer tells the new one from the old.
 */
export const cameSince = (lay: Lay, tickets: readonly DeskTicket[]): readonly DeskTicket[] =>
  tickets.filter((ticket) => {
    const { id } = ticket.item;
    const end = offerEnd(ticket);
    return ticket.state === "here" && (!lay.has(id) || (end !== undefined && end !== lay.get(id)));
  });

/**
 * Whether something changed hands, by the desk's own list: what the player has already goes by its reservation, what the
 * desk sold by its offer. Undefined with an older server, whose list does not say it.
 */
export const handedIn = (
  handedOver: readonly DeskHandover[] | null,
  { from, item }: Held,
): boolean | undefined =>
  handedOver?.some(({ id, saleId }) => (from === "sale" ? saleId : id) === item.id);

/**
 * How far the server's clock is ahead, after one more answer. What is known stays as long as the answer allows it, so no
 * countdown jumps back with one that was long on its way, and a clock that was put right is followed at once.
 */
export const aheadAfter = (known: number | null, said: SaidClock | null): number | null => {
  if (said === null) return known;
  const { aheadMs, tookMs } = said;
  return known === null ? aheadMs : Math.min(Math.max(known, aheadMs), aheadMs + tookMs);
};
