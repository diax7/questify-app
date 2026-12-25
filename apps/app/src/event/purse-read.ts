import type { Session } from "#src/api/session.ts";
import { fetchHome, type HomeAnswer } from "#src/event/home-api.ts";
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
/** The newest read of each event: what an earlier one brings is older. */
const newest = new Map<string, symbol>();

/** What can be spent by Home's answer: null once the shop has closed, undefined when the answer does not say. */
function spendableOf(answer: HomeAnswer): number | null | undefined {
  if (answer.kind !== "home" || answer.home.standing.status !== "active") return undefined;
  return shopClosed(answer.home.shopWindow) ? null : answer.home.standing.balance;
}

/** Home is asked and not the shop: it says the balance in every event, also in one whose shop is switched off. */
async function readPurse(
  session: Pick<Session, "request">,
  eventId: string,
  known: number,
): Promise<void> {
  const note = asksBalance();
  const turn = Symbol(eventId);
  newest.set(eventId, turn);
  const answer = await fetchHome(session, eventId);
  if (answer.kind === "network" || newest.get(eventId) !== turn) return;
  behind.delete(eventId);
  const spendable = spendableOf(answer);
  // A number that came meanwhile is newer: another quest was finished on this phone, or a page of its own read it.
  if (spendable !== undefined && balanceOf(eventId) === known) note(eventId, spendable);
}

/**
 * Brings the purse up to date once the quest list tells of a payment whose answer never came to this phone: the event's
 * team or a kiosk scanned the player's code, a photo was approved, or the answer was lost on its way back. The list names
 * no balance and the phone works out none, because it cannot know what was bought meanwhile: the server is asked. A purse
 * is never made here: where this phone knows of none, none is shown. `before` is the list this phone held until now, with
 * its own answers in it (`list-after.ts`), so those are no news.
 */
export function purseAfter(
  session: Pick<Session, "request">,
  eventId: string,
  before: QuestsView | null,
  now: QuestsView | null,
): void {
  const known = balanceOf(eventId);
  if (known === null || before === null || now === null) return;
  if (paidBy(before) !== paidBy(now)) behind.add(eventId);
  if (behind.has(eventId)) void readPurse(session, eventId, known);
}
