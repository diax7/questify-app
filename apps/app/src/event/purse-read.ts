import type { Session } from "#src/api/session.ts";
import { fetchHome, type Home } from "#src/event/home-api.ts";
import { asksBalance, balanceOf } from "#src/event/purse.ts";
import type { QuestsView } from "#src/event/quests-api.ts";
import { shopClosed } from "#src/event/shop-window.ts";

/** What each stage has paid by this list. One that starts again each day or week counts from then on. */
const paidBy = ({ categories }: QuestsView): string =>
  JSON.stringify(
    categories.map(({ resetsAt, bonus, quests }) => [
      resetsAt,
      quests.reduce((sum, { earned }) => sum + earned, bonus.earned),
    ]),
  );

/** The events whose purse does not have yet what their list tells of: a read that was lost is made with the next list. */
const behind = new Set<string>();
/** The newest read of each event, until it has its answer: what an earlier one brings is older. */
const newest = new Map<string, symbol>();

/** Tells the purse what an event's Home says of it: nothing left to spend once the shop has closed, and no word from a player who is not in. */
export function pursedBy(
  { standing, shopWindow }: Home,
  eventId: string,
  tell: (eventId: string, balance: number | null) => void,
): void {
  if (standing.status === "active") {
    tell(eventId, shopClosed(shopWindow) ? null : standing.balance);
  }
}

/** Home is asked and not the shop: it says the balance in every event, also in one whose shop is switched off. */
async function readPurse(session: Pick<Session, "request">, eventId: string): Promise<void> {
  const note = asksBalance();
  const turn = Symbol(eventId);
  newest.set(eventId, turn);
  const answer = await fetchHome(session, eventId);
  if (newest.get(eventId) !== turn) return;
  newest.delete(eventId);
  if (answer.kind === "network") return;
  behind.delete(eventId);
  if (answer.kind === "home") pursedBy(answer.home, eventId, note);
}

/** For a visit that begins where no Home is read: a read that is lost is made with the next list of quests. */
export function firstPurse(session: Pick<Session, "request">, eventId: string): void {
  behind.add(eventId);
  void readPurse(session, eventId);
}

/** After a payment of this phone: a first read that has no answer yet may bring what was there before it. */
export function firstPurseAgain(session: Pick<Session, "request">, eventId: string): void {
  if (balanceOf(eventId) === null && behind.has(eventId)) void readPurse(session, eventId);
}

/**
 * After a payment that may be heard of late or twice, such as one at the prize desk: whatever its answer said, the server is
 * asked what is there now.
 */
export function renewPurse(session: Pick<Session, "request">, eventId: string): void {
  if (balanceOf(eventId) === null) return;
  behind.add(eventId);
  void readPurse(session, eventId);
}

/**
 * Brings the purse up to date once the quest list tells of a payment whose answer never came to this phone: the event's
 * team or a kiosk scanned the player's code, a photo was approved, or the answer was lost on its way back. The list names
 * no balance and the phone works out none, because it cannot know what was bought meanwhile: the server is asked. A purse
 * is never made here, unless its first read was lost: where this phone knows of none, none is shown. `before` is the list
 * this phone held until now, with its own answers in it (`list-after.ts`), so those are no news.
 */
export function purseAfter(
  session: Pick<Session, "request">,
  eventId: string,
  before: QuestsView | null,
  now: QuestsView | null,
): void {
  if (now === null) return;
  const paid = before !== null && balanceOf(eventId) !== null && paidBy(before) !== paidBy(now);
  if (paid) behind.add(eventId);
  // One that is on its way is not asked for twice, unless something was paid since.
  if (paid || (behind.has(eventId) && !newest.has(eventId))) void readPurse(session, eventId);
}
