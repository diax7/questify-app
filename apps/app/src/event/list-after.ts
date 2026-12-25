import type { Award } from "#src/event/award.ts";
import { isFree, nextStop, nextStopAfter, openedBy } from "#src/event/next-stop.ts";
import { findQuest, type Category, type Quest, type QuestsView } from "#src/event/quests-api.ts";

type Said = Pick<Award, "mode" | "points" | "first" | "stage">;

/** One answer of the server about one quest. */
export type Finish = Readonly<{
  questId: string;
  award: Said;
  /** The quest as it was played; undefined where nobody knew it, as for a scanned code. */
  played: Partial<Pick<Quest, "done" | "waiting">> | undefined;
  now: number;
}>;

/** A game that is done was won, or its tries are used up. */
function gameAfter(game: Quest["game"], mode: Said["mode"]): Quest["game"] {
  if (game === null) return null;
  return mode === "spent" ? { ...game, attemptsLeft: 0 } : { ...game, passed: true };
}

/** The quest with that answer in it: with the event's team, or done once more, and what it has earned by now. */
function answered(quest: Quest, { mode, points, first }: Said): Quest {
  if (mode === "waiting")
    return {
      ...quest,
      waiting: quest.waiting + 1,
      waitingPoints: (quest.waitingPoints ?? 0) + points,
    };
  const done = mode === "won" ? quest.done + 1 : Math.max(1, quest.done);
  return {
    ...quest,
    done,
    earned: quest.earned + points + (first?.points ?? 0),
    state: done >= quest.repeatCap ? "done" : quest.state,
    game: gameAfter(quest.game, mode),
    meet: quest.meet === null ? null : { ...quest.meet, today: quest.meet.today + 1 },
  };
}

/** An answer that only waits for the event's team opens nothing behind it yet. */
const opens = ({ mode }: Said): boolean => mode !== "waiting";

/** A quest that only the order of its stage held shut, with its own window next, as the server decides it (`questState`). */
function freed(quest: Quest, now: number): Quest {
  const free: Quest = { ...quest, lock: null };
  if (quest.opensAt !== null && Date.parse(quest.opensAt) > now)
    return { ...free, state: "not_yet" };
  const over = quest.closesAt !== null && Date.parse(quest.closesAt) <= now;
  return { ...free, state: over ? "closed" : "open" };
}

function stageAfter(stage: Category, { questId, award, now }: Finish): Category {
  const opened = opens(award) ? openedBy(questId, stage) : [];
  const paid = award.stage === null ? {} : { earned: award.stage.points, settled: true };
  return {
    ...stage,
    bonus: { ...stage.bonus, ...paid },
    quests: stage.quests.map((quest) => {
      if (quest.id === questId) return answered(quest, award);
      return opened.includes(quest) ? freed(quest, now) : quest;
    }),
  };
}

const isMore = (now: number, before: number | undefined): boolean =>
  before !== undefined && now > before;

/** A list that was read in between, or that told of this answer itself, has it already. */
const counted = (quest: Quest, { award: { mode }, played }: Finish): boolean =>
  quest.state === "done" ||
  (mode === "waiting" ? isMore(quest.waiting, played?.waiting) : isMore(quest.done, played?.done));

/**
 * The list this phone holds with one answer of the server in it, so what was just finished stands there at once: nothing
 * waits for the next list, and nothing is lost with it. That one then says the same, and all that this phone cannot know,
 * such as a stage that opens after another.
 */
export function listAfter(view: QuestsView, finish: Finish): QuestsView {
  const { questId } = finish;
  const quest = findQuest(view.categories, questId);
  if (quest === undefined || counted(quest, finish)) return view;
  const categories = view.categories.map((stage) =>
    stage.quests.includes(quest) ? stageAfter(stage, finish) : stage,
  );
  // What can be done again is still what it was; anything else hands over to the one after it.
  const next = isFree(answered(quest, finish.award))
    ? nextStop(view)
    : nextStopAfter(view, questId, opens(finish.award));
  const open = next !== null && findQuest(categories, next.id)?.state === "open";
  return { ...view, categories, upNextId: open ? next.id : null };
}
