import { awardOf, type Paid, type PayingQuest } from "#src/event/award.ts";
import { nextStop, nextStopAfter } from "#src/event/next-stop.ts";
import type { PlayerNumbers, Quest, QuestsView } from "#src/event/quests-api.ts";
import { bigMoment, type Ahead, type Taken } from "#src/seal/follow.ts";

/** What a quest pays while the event has none that pays anything. */
const POINTS = 50;
/** How far a win takes the player up. */
const PLACES = 2;

const questsIn = (view: QuestsView | null): readonly Quest[] =>
  view?.categories.flatMap((stage) => stage.quests) ?? [];
const pays = ({ points }: Quest): boolean => points > 0;
const allDone = (quests: readonly Quest[]): boolean =>
  quests.length > 0 && quests.every(({ state }) => state === "done");

/** The quest the player would do next, or the last one for a player who has done them all: one that pays, if any does. */
function questOf(view: QuestsView | null): Quest | undefined {
  const quests = questsIn(view);
  const paying = quests.filter(pays);
  if (allDone(quests)) return paying.at(-1) ?? quests.at(-1);
  const next = view === null ? null : nextStop(view);
  return next !== null && pays(next) ? next : (paying[0] ?? next ?? quests[0]);
}

const payingOf = (quest: Quest | undefined): PayingQuest | null =>
  quest === undefined ? null : { ...quest, points: quest.points || POINTS };

/** The way on, as after a real one: the quest after this one, or nothing when all are done. */
function aheadOf(view: QuestsView | null, quest: Quest | undefined): Ahead {
  const next = view === null || quest === undefined ? null : nextStopAfter(view, quest.id);
  return next === null ? { kind: "nothing" } : { kind: "quest", quest: next };
}

/**
 * A quest finished by the sample player of the organizer's live phone, in the shape every finished quest has. Nothing was
 * sent and nothing is kept: the purse and the place on the phone stay what they were. For a player who has done
 * everything it is the event's last quest, so the end of the event follows it.
 */
export function sampleWin(
  eventId: string,
  view: QuestsView | null,
  { balance, rank }: PlayerNumbers,
): Taken {
  const quest = questOf(view);
  const paying = payingOf(quest);
  const points = paying?.points ?? POINTS;
  const answer: Paid = {
    points,
    eventId,
    replayed: false,
    balance: balance === null ? null : balance + points,
    rank: rank === null ? null : Math.max(1, rank - PLACES),
    levelUp: null,
    bonus: null,
    item: null,
    boost: null,
    firstBonus: null,
    streakBonus: null,
  };
  const award = {
    ...awardOf(paying, answer, { eventId, balance, rank }),
    last: allDone(questsIn(view)),
  };
  return {
    questId: quest?.id ?? "",
    award,
    ahead: aheadOf(view, quest),
    continues: bigMoment(award) !== null,
  };
}
