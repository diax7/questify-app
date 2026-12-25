import { keptPerEvent } from "#src/event/kept-per-event.ts";
import type { KeyValueStore } from "#src/event/launch.ts";
import type { MyRedemption, ShopView } from "#src/event/shop-api.ts";
import { forgetYeses } from "#src/souk/yeses.ts";

/**
 * The tickets this phone last showed waiting, in each event, so the one the desk has taken since is torn in front of its
 * player, once, whether they stand under My QR or come back to the rewards. It is this player's alone and goes when they
 * sign out.
 */
export const TICKETS_KEY = "questify.tickets";

export type TicketMemory = Readonly<{
  /** Undefined until a ticket was shown: what was used by then simply lies there. */
  live?: readonly string[];
  /** The last ones torn under My QR: they are used, also while an older list of the shop still has them waiting. */
  torn?: readonly string[];
}>;

/** So many torn tickets are remembered; the list has long caught up with the ones before them. */
const MOST = 20;

const idsIn = (kept: unknown): readonly string[] | undefined =>
  Array.isArray(kept) ? kept.filter((id) => typeof id === "string") : undefined;

const memory = keptPerEvent<TicketMemory>(TICKETS_KEY, (kept) => {
  const [live, torn] = [idsIn(kept["live"]), idsIn(kept["torn"])];
  return { ...(live && { live }), ...(torn && { torn }) };
});
export const {
  use: useTicketMemory,
  of: ticketsOf,
  recall: recallTickets,
  change: noteTickets,
} = memory;

/** At sign-out: the player's tickets, and what they answered the prize desk. */
export const emptyTickets = (): void => {
  memory.empty();
  forgetYeses();
};

type Held = Pick<MyRedemption, "id" | "status">;

/** The tickets that wait at the desk now. */
export const waitingOf = (tickets: readonly Held[]): readonly string[] =>
  tickets.filter(({ status }) => status === "reserved").map(({ id }) => id);

/** Of the tickets shown waiting before, the ones the desk has taken since: only the server's word tears a ticket. */
export const takenOf = (
  tickets: readonly Held[],
  live: readonly string[] | undefined,
): readonly string[] =>
  tickets
    .filter(({ id, status }) => status === "handed_over" && live?.includes(id) === true)
    .map(({ id }) => id);

/** Whether the waiting tickets are others than the ones remembered. */
export const sameTickets = (
  one: readonly string[],
  other: readonly string[] | undefined,
): boolean =>
  other !== undefined && one.length === other.length && one.every((id) => other.includes(id));

/** A ticket was torn under My QR: among the rewards it is used from now on, and is not torn once more. */
export async function noteTorn(store: KeyValueStore, eventId: string, id: string): Promise<void> {
  await recallTickets(store, eventId);
  const { live, torn = [] } = ticketsOf(eventId) ?? {};
  await noteTickets(store, eventId, {
    ...(live && { live: live.filter((one) => one !== id) }),
    torn: [...torn, id].slice(-MOST),
  });
}

/** The shop with every ticket that was torn under My QR as the used one it is, also before its own list says so. */
export const withTorn = (view: ShopView, torn: TicketMemory["torn"] = []): ShopView => ({
  ...view,
  redemptions: view.redemptions.map((mine) =>
    mine.status === "reserved" && torn.includes(mine.id)
      ? { ...mine, status: "handed_over" }
      : mine,
  ),
});
