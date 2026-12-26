import { isRecordedAgain } from "#src/event/amount.ts";
import type { ResultAnswer } from "#src/event/games.ts";
import { isAllDone } from "#src/event/next-stop.ts";
import type { QuizStep } from "#src/event/plays.ts";
import {
  paidExtrasOf,
  type Category,
  type ItemGiven,
  type PaidExtras,
  type PlayerNumbers,
  type Quest,
  type QuestsView,
} from "#src/event/quests-api.ts";
import { countsForStage, isStageDone, inStage } from "#src/event/quest-state.ts";
import type { SendAnswer } from "#src/event/submissions.ts";
import type { Bilingual } from "#src/i18n/text.ts";
import type { LevelUp } from "#src/questify/level.ts";

/** What a paying answer says, whichever of the twelve kinds of quest it came from. */
export type Paid = PaidExtras &
  Readonly<{
    points: number;
    /** The event's team still has to look at the answer: nothing is paid yet, and `points` is what it will pay. */
    waiting?: boolean;
    /** No payment, but a game whose tries are used up: nothing was won, though it may have finished its stage. */
    spent?: boolean;
    /** It came while nobody looked, and is told now: the balance and the place in it can be old ones. */
    late?: boolean;
    quiz?: Score;
    /** Whom the player met, for a meeting. */
    met?: Readonly<{ username: string }>;
  }>;

type Score = Readonly<{ right: number; total: number }>;

/** What a game comes to whose tries are used up without a win: no payment, though it may have finished its stage. */
export const NOTHING_WON: Paid = { ...paidExtrasOf({}), points: 0, spent: true };

/** The same by its last try: a short one says what the stage paid, after any other only the next list does. */
export const lastTry = (end: Exclude<ResultAnswer, { kind: "passed" }>): Paid =>
  end.kind === "short" ? { ...end, points: 0, spent: true } : NOTHING_WON;

/** What a finished quest is shown by. */
export type NamedQuest = Pick<Quest, "id" | "type" | "title"> & Partial<Pick<Quest, "submission">>;

/**
 * The same with what it is worth (a quest worth nothing is won with nothing) and, where it is known, how often it was done
 * and how many answers were in review.
 */
export type PayingQuest = NamedQuest &
  Pick<Quest, "points"> &
  Partial<Pick<Quest, "done" | "waiting">>;

/**
 * A finished quest, in one shape for every kind, so there is one ending for all of them (ADR-845). It holds only what
 * the server confirmed, and each win on its own: a sum would hide one.
 */
export type Award = Readonly<{
  /** Null for a scan whose quest no list has named yet. */
  quest: NamedQuest | null;
  /**
   * `again`: on record already, and nothing is paid now. `waiting`: in the hands of the event's team. `spent`: a game
   * nobody won, which has no seal and is here only for the stage or the event it finished.
   */
  mode: "won" | "again" | "waiting" | "spent";
  /** The quest's own points; for `waiting` what they will be. */
  points: number;
  /** What the player can spend now, with everything below in it. */
  balance: number | null;
  rank: number | null;
  /** Both as the phone knew them until this answer. */
  before: PlayerNumbers;
  quiz: Score | null;
  /** The bonus for being among the first, with the player's own place; one that was missed is not here. */
  first: Readonly<{ slots: number; points: number; place: number }> | null;
  /** That bonus was still there when the player answered, and somebody else has it now. */
  firstGone: boolean;
  streak: Readonly<{ days: number; points: number }> | null;
  item: ItemGiven | null;
  level: LevelUp | null;
  /** How many times its points a running boost paid. */
  boosted: number | null;
  /** The name of the player they met. */
  met: string | null;
  /**
   * Whose purse it went into: this event's, or that of another of the player's events, whose words, purse and next quest
   * do not fit here. `unknown` until a list has named the quest of a scan whose answer does not say.
   */
  paidIn: "here" | "elsewhere" | "unknown";
  /** The stage this quest finished, with its bonus. */
  stage: Readonly<{ name: Bilingual; points: number; item: ItemGiven | null }> | null;
  /** Every quest of the event is done now. */
  last: boolean;
}>;

/** A finished quiz as a payment, also with no right answer at all; null while it runs, and for one that was taken back. */
export const quizPaid = (step: QuizStep): Paid | null =>
  step.quiz.status === "finished"
    ? {
        ...step,
        points: step.quiz.earned,
        quiz: { right: step.quiz.rightCount, total: step.quiz.total },
      }
    : null;

/** A sent text or photo as a payment: at once, or once the event's team approved it. */
export const sentPaid = (answer: Extract<SendAnswer, { kind: "sent" }>): Paid => ({
  ...answer,
  waiting: answer.status === "pending",
});

function modeOf(quest: Pick<Quest, "points"> | null, answer: Paid): Award["mode"] {
  if (answer.waiting === true) return "waiting";
  if (answer.spent === true) return "spent";
  // A quest worth nothing is won with nothing, also when a lost answer had to be asked for twice.
  return isRecordedAgain(answer) && quest?.points !== 0 ? "again" : "won";
}

/** What the phone knows as a paying answer arrives: the event it is in, and the player's numbers there until now. */
export type Standing = PlayerNumbers &
  Readonly<{
    eventId: string;
    /** The quest still held out its bonus for the first. */
    offered?: boolean | undefined;
  }>;

function purseOf(quest: NamedQuest | null, answer: Paid, eventId: string): Award["paidIn"] {
  if (answer.eventId !== null) return answer.eventId === eventId ? "here" : "elsewhere";
  return quest === null ? "unknown" : "here";
}

/** The bonus for being among the first; null for one that was missed. */
const firstOf = (bonus: PaidExtras["firstBonus"]): Award["first"] =>
  bonus === null || bonus.place === null
    ? null
    : { slots: bonus.slots, points: bonus.points, place: bonus.place };

/** The bonus the quest still held out, and that the answer came too late for. */
const goneOf = (bonus: PaidExtras["firstBonus"], offered: boolean | undefined): boolean =>
  offered === true && bonus?.place === null;

/** The stage whose bonus came with the answer. */
const paidStage = (bonus: PaidExtras["bonus"]): Award["stage"] =>
  bonus === null ? null : { name: bonus.category, points: bonus.points, item: bonus.item };

/** What an answer that paid is worth showing, before the list has been read again. */
export function awardOf(
  quest: PayingQuest | null,
  answer: Paid,
  { eventId, offered, ...before }: Standing,
): Award {
  return {
    quest,
    mode: modeOf(quest, answer),
    points: answer.points,
    balance: answer.balance,
    rank: answer.rank,
    before,
    quiz: answer.quiz ?? null,
    first: firstOf(answer.firstBonus),
    firstGone: goneOf(answer.firstBonus, offered),
    streak: answer.streakBonus,
    item: answer.item,
    level: answer.levelUp,
    boosted: answer.boost?.multiplier ?? null,
    met: answer.met?.username ?? null,
    paidIn: purseOf(quest, answer, eventId),
    stage: paidStage(answer.bonus),
    last: false,
  };
}

/**
 * The stage this quest has just completed, for the answers that name none: it had no bonus, or the quest itself paid
 * nothing. A quest that can be done again completes its stage the first time only. Its bonus is what the stage has paid
 * since the list from before (`held`): one that was paid long ago, before the organizer added this quest, does not come
 * again.
 */
function stageDone(stage: Category, quest: Quest, held: QuestsView | null): Award["stage"] {
  if (!countsForStage(quest) || quest.done !== 1 || !isStageDone(stage)) return null;
  const before = held?.categories.find(({ id }) => id === stage.id)?.bonus.earned;
  const points = before === undefined ? 0 : Math.max(0, stage.bonus.earned - before);
  return { name: stage.name, points, item: null };
}

/**
 * The same award once the list has been read again. The list names the quest of a scan, and says whether the stage and
 * the whole event are done now. A quest no list ever had was paid in another event; one that was known and is gone, like
 * a flash quest whose time ended, was not. `held` is the list the phone had until then.
 */
export function awardAfter(
  award: Award,
  questId: string,
  view: QuestsView,
  held: QuestsView | null,
): Award {
  const place = inStage(view, questId);
  if (place === null) {
    return award.paidIn === "unknown" ? { ...award, paidIn: "elsewhere" } : award;
  }
  const { stage, quest } = place;
  const named: Award = { ...award, quest: award.quest ?? quest, paidIn: "here" };
  if (award.mode === "again" || award.mode === "waiting") return named;
  return { ...named, stage: award.stage ?? stageDone(stage, quest, held), last: isAllDone(view) };
}

/** What the purse shows until the seal lands, once it has, and once the bonus of a finished stage has come. */
export type PurseSteps = Readonly<{ before: number; sealed: number; after: number }>;

/** An answer in review moves no purse, and nor does one that nobody knows yet to be this event's. */
const balanceAfter = (
  { mode, paidIn, balance }: Award,
  before: number,
  now: number | null,
): number => (paidIn === "here" && mode !== "waiting" ? (balance ?? now ?? before) : before);

/**
 * The steps of the purse, or null where this event shows none, or did not pay. `now` is what the phone knows by now: that
 * is where the purse goes when the award itself names no balance.
 */
export function purseSteps(award: Award, now: number | null = null): PurseSteps | null {
  const before = award.before.balance;
  if (before === null || award.paidIn === "elsewhere") return null;
  const after = balanceAfter(award, before, now);
  const bonus = after === before ? 0 : (award.stage?.points ?? 0);
  return { before, sealed: after - bonus, after };
}
