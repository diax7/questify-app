import type { Session } from "#src/api/session.ts";
import { awardAfter, awardOf, type Award, type Paid, type PayingQuest } from "#src/event/award.ts";
import { listAfter } from "#src/event/list-after.ts";
import { nextStop, nextStopAfter } from "#src/event/next-stop.ts";
import { noteRank, rankOf } from "#src/event/place.ts";
import { balanceOf, noteBalance } from "#src/event/purse.ts";
import { firstPurseAgain } from "#src/event/purse-read.ts";
import { inTurn, questsOf } from "#src/event/quest-list.ts";
import { fetchQuests, findQuest, type Quest, type QuestsView } from "#src/event/quests-api.ts";
import { noteCompletion } from "#src/questify/completion-signal.ts";

/**
 * Where a finished quest leads: the next quest, nowhere because nothing is open for this player now (`nothing`), or
 * `unknown` because no list could tell.
 */
export type Ahead =
  | Readonly<{ kind: "nothing" | "unknown" }>
  | Readonly<{ kind: "quest"; quest: Quest }>;

/** A finished quest as its seal shows it. */
export type Taken = Readonly<{
  questId: string;
  award: Award;
  ahead: Ahead;
  /** Whether a big moment was known to follow when the way on was decided: the button then leads to that. */
  continues: boolean;
}>;

/**
 * A paying answer, and the quest it was for; without `quest` the phone looks for it in the list it holds. `offered`: the
 * quest still held out its bonus for the first until then.
 */
export type Receipt = Readonly<{
  questId: string;
  quest?: PayingQuest;
  answer: Paid;
  offered?: boolean;
}>;

/** How long a seal waits for the new list, which says what is next, on top of the check before it. */
export const DECIDE_BY_MS = 600;
/** Longer for a scan no list has named yet: without the new one it has neither a name nor a seal of its own. */
export const NAME_BY_MS = 2400;

const UNKNOWN: Ahead = { kind: "unknown" };

/** Where the player goes once everything has been shown. After the last quest of an event only the trail is left. */
export const leadsTo = ({ award, ahead }: Taken): Ahead => (award.last ? UNKNOWN : ahead);

/** The big moment after a seal: the event's last quest opens the gate, a finished stage raises its flag. */
export const bigMoment = (award: Award): "event" | "stage" | null =>
  award.last ? "event" : award.stage === null ? null : "stage";

/**
 * Keeps the new balance and place for every screen, unless something newer came meanwhile. A purse is only brought up to
 * date, never made: an event whose shop is off or closed has none, and a paying answer does not say so.
 */
function keep(eventId: string, { balance, rank, before }: Award): void {
  if (balance !== null && before.balance !== null && balanceOf(eventId) === before.balance) {
    noteBalance(eventId, balance);
  }
  if (rank !== null && rankOf(eventId) === before.rank) noteRank(eventId, rank);
}

function aheadIn(view: QuestsView): Ahead {
  const quest = nextStop(view);
  return quest === null ? { kind: "nothing" } : { kind: "quest", quest };
}

/** The way on by the list from before this quest, which cannot say that nothing is open now. */
function aheadAfter(held: QuestsView | null, questId: string, { mode }: Award): Ahead {
  const quest = held === null ? null : nextStopAfter(held, questId, mode !== "waiting");
  return quest === null ? UNKNOWN : { kind: "quest", quest };
}

/** Whether a list has this payment already: only the list told of it, or it was read again while the answer came. */
function tellsOf(view: QuestsView, { questId, quest }: Receipt): boolean {
  const done = findQuest(view.categories, questId)?.done;
  return quest?.done !== undefined && done !== undefined && done > quest.done;
}

/** Whether a stage has started again since this list came: what it says is done was done before that. */
const isOutdated = ({ categories }: QuestsView): boolean =>
  categories.some(({ resetsAt }) => resetsAt !== null && Date.parse(resetsAt) <= Date.now());

/**
 * The same in the list: the trail lights the lantern by this answer, also when the next list is late or lost. That is
 * enough to know whether the quest finished its stage or the whole event, so the award says it before the server's list,
 * unless a new day has begun since. A phone that holds no list yet takes its turn all the same: one that was asked for
 * before this answer is an old one.
 */
function keepInList(eventId: string, receipt: Receipt, award: Award): Award {
  const { questId, quest } = receipt;
  const held = questsOf(eventId);
  const kept = held && listAfter(held, { questId, award, played: quest, now: Date.now() });
  inTurn(eventId)(kept);
  return kept === null || isOutdated(kept) ? award : awardAfter(award, questId, kept, held);
}

/** Keeps all that an answer of this event changed, and says what this phone knows of it by itself. */
function keepAll(eventId: string, receipt: Receipt, award: Award): Award {
  if (award.paidIn !== "here") return award;
  keep(eventId, award);
  return keepInList(eventId, receipt, award);
}

const questIn = (held: QuestsView | null, { quest, questId }: Receipt): PayingQuest | null =>
  quest ?? findQuest(held?.categories ?? [], questId) ?? null;

/** Everything a quest paid, as the balance after it has it. */
const sumOf = ({ points, first, streak, stage }: Award): number =>
  points + (first?.points ?? 0) + (streak?.points ?? 0) + (stage?.points ?? 0);

/**
 * An answer that is told `late` has the balance and the place of its own moment. They still hold when that balance is
 * what the phone knows with this payment in it; after anything else that was paid or bought since, they are left out.
 */
function withoutOldNumbers(award: Award, late: boolean): Award {
  const known = award.before.balance;
  const holds = !late || (known !== null && award.balance === known + sumOf(award));
  return holds ? award : { ...award, balance: null, rank: null };
}

/**
 * The page once a late list has come: what that adds is shown. A stage that this page has named stays, also when a quest
 * was added to it since. The end of the event does not: that list knows of more to do, so nothing big follows.
 */
function later(shown: Taken, award: Award): Taken {
  const named = bigMoment(shown.award) === "stage" && bigMoment(award) === null;
  const now = named ? { ...award, stage: shown.award.stage } : award;
  return { ...shown, award: now, continues: shown.continues && bigMoment(now) !== null };
}

/**
 * Follows one paying answer: what the player has now is kept at once, the list is read again unless it tells of this
 * payment already, and the award is shown together with its way on, so nothing on its page comes later. That way is
 * decided once, by the new list or, when it is late, by the one the phone holds, and does not change under a thumb
 * unless the event turns out not to be over; what a late list adds to the award is shown then (`later`).
 * Everything is kept also when the player has left the screen. Returns how to stop showing.
 */
export function follow(
  session: Pick<Session, "request">,
  eventId: string,
  receipt: Receipt,
  show: (taken: Taken) => void,
): () => void {
  const { questId } = receipt;
  const held = questsOf(eventId);
  const standing = {
    eventId,
    balance: balanceOf(eventId),
    rank: rankOf(eventId),
    offered: receipt.offered,
  };
  const first = withoutOldNumbers(
    awardOf(questIn(held, receipt), receipt.answer, standing),
    receipt.answer.late === true,
  );
  const known = keepAll(eventId, receipt, first);
  // Every kind of quest ends here, so the level and the achievements are asked for after each of them.
  if (first.mode === "won") noteCompletion();

  let shown: Taken | null = null;
  let watched = true;
  const tell = (award: Award, ahead: Ahead) => {
    if (!watched) return;
    shown =
      shown === null
        ? { questId, award, ahead, continues: bigMoment(award) !== null }
        : later(shown, award);
    show(shown);
  };
  // Another event's quest leads nowhere here: there is nothing to read, and nothing of this event is next.
  if (first.paidIn === "elsewhere") {
    tell(first, UNKNOWN);
    return () => undefined;
  }
  if (first.mode === "won") firstPurseAgain(session, eventId);
  if (held !== null && tellsOf(held, receipt)) {
    tell(awardAfter(first, questId, held, null), aheadIn(held));
    return () => undefined;
  }
  const fallback = first.paidIn === "here" ? aheadAfter(held, questId, first) : UNKNOWN;
  const wait = first.quest === null ? NAME_BY_MS : DECIDE_BY_MS;
  const late = setTimeout(() => tell(known, fallback), wait);

  void fetchQuests(session, eventId).then((list) => {
    clearTimeout(late);
    if (list.kind !== "quests") {
      tell(known, fallback);
      return;
    }
    const award = awardAfter(first, questId, list.view, held);
    if (first.paidIn === "unknown" && award.paidIn === "here") keep(eventId, award);
    tell(award, award.paidIn === "elsewhere" ? UNKNOWN : aheadIn(list.view));
  });
  return () => {
    watched = false;
    clearTimeout(late);
  };
}
