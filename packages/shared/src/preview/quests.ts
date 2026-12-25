import { questTypeShown } from "#src/event/player-view";
import { questFactsSchema } from "#src/quests/facts";
import { isLivePoll, questValue } from "#src/quests/registry";
import { sampleTime, textOf, type Sample } from "#src/preview/sample";
import type { PreviewCategory, PreviewQuest } from "#src/preview/team";

/**
 * The event's quests as the sample player reads them (`GET /v1/events/{id}/quests`). The server decides this in SQL and
 * `apps/api/src/home/home.ts`; here the same rules run over the team's own list, so an unsaved quest is drawn like a saved
 * one. `apps/api/test/events/preview-bodies.int.test.ts` holds the two answers side by side.
 */

type Lock = "category_not_started" | "category_locked" | "order_locked";
type State = "done" | "not_live" | "paused" | "locked" | "not_yet" | "closed" | "open";
export type FeatureOn = (feature: string) => boolean;

const NO_FACTS = { placeName: null, minutes: null, difficulty: null, tip: null } as const;

const timeOf = (instant: string | null): number | null =>
  instant === null ? null : Date.parse(instant);

/** One number of a quest's rules by its name, or null: the list of quests takes nothing else out of `config`. */
export function limitOf(
  quest: PreviewQuest,
  name: "needed" | "dailyCap" | "attempts" | "timerSeconds",
): number | null {
  const value = quest.config[name];
  return typeof value === "number" ? value : null;
}

export const questionsOf = (quest: PreviewQuest): number => {
  const questions = quest.config["questions"];
  return Array.isArray(questions) ? questions.length : 0;
};

/** What one full pass of a quest pays. */
export const valueOf = (quest: PreviewQuest): number =>
  questValue({ ...quest, quizMaxPoints: questionsOf(quest) * quest.points });

/** A flash quest is listed only inside its window, for as long as it runs. */
function flashShown(quest: PreviewQuest, sample: Sample): boolean {
  const [opens, closes] = [
    timeOf(sampleTime(sample, quest.opensAt)),
    timeOf(sampleTime(sample, quest.closesAt)),
  ];
  return opens !== null && closes !== null && opens <= sample.now && sample.now < closes;
}

/** Whether players find this quest in the list: a live poll is a card over the tabs instead (ADR-220). */
const isListed = (quest: PreviewQuest, on: FeatureOn, sample: Sample): boolean =>
  quest.visible &&
  !isLivePoll(quest.type, quest.config) &&
  questTypeShown(quest.type, on) &&
  (quest.flash !== true || (on("flashQuests") && flashShown(quest, sample)));

/** The categories and quests a player can see, in their order: a hidden category waits to be found. */
export const shownCategories = (
  categories: readonly PreviewCategory[],
  on: FeatureOn,
  sample: Sample,
): readonly PreviewCategory[] =>
  categories
    .filter((category) => !category.hidden)
    .map((category) => ({
      ...category,
      quests: category.quests.filter((quest) => isListed(quest, on, sample)),
    }))
    .filter((category) => category.quests.length > 0);

/** The quests the sample player has done: the first ones of the list, as far as their standing goes. */
export function doneQuests(
  categories: readonly PreviewCategory[],
  sample: Sample,
): ReadonlySet<string> {
  const quests = categories.flatMap((category) => category.quests);
  const count = Math.floor(quests.length * sample.done);
  return new Set(quests.slice(0, count).map((quest) => quest.id));
}

const isCleared = (category: PreviewCategory, done: ReadonlySet<string>): boolean =>
  category.quests.every((quest) => done.has(quest.id));

/** An earlier quest of an in-order category that the player still has to do. */
const isAhead = (quest: PreviewQuest, done: ReadonlySet<string>, sample: Sample): boolean => {
  const closes = timeOf(sampleTime(sample, quest.closesAt));
  return (
    quest.flash !== true &&
    quest.skipped !== true &&
    !done.has(quest.id) &&
    (closes === null || closes > sample.now)
  );
};

function lockOf(
  quest: PreviewQuest,
  {
    category,
    first,
    done,
    sample,
  }: Readonly<{
    category: PreviewCategory;
    /** The category that opens this one, when the player can see it. */
    first: PreviewCategory | undefined;
    done: ReadonlySet<string>;
    sample: Sample;
  }>,
): Lock | null {
  const opens = timeOf(sampleTime(sample, category.opensAt));
  if (opens !== null && opens > sample.now) return "category_not_started";
  if (first !== undefined && !isCleared(first, done)) return "category_locked";
  const before = category.quests.slice(0, category.quests.indexOf(quest));
  const waits =
    category.orderMode === "in_order" &&
    quest.flash !== true &&
    before.some((earlier) => isAhead(earlier, done, sample));
  return waits ? "order_locked" : null;
}

/** A quest's own window, once nothing else holds it. */
function windowState(quest: PreviewQuest, sample: Sample): "not_yet" | "closed" | "open" {
  const opens = timeOf(sampleTime(sample, quest.opensAt));
  const closes = timeOf(sampleTime(sample, quest.closesAt));
  if (opens !== null && opens > sample.now) return "not_yet";
  return closes !== null && closes <= sample.now ? "closed" : "open";
}

function stateOf(quest: PreviewQuest, lock: Lock | null, done: boolean, sample: Sample): State {
  if (done) return "done";
  if (sample.statusNow !== "live") return "not_live";
  if (quest.paused === true) return "paused";
  return lock === null ? windowState(quest, sample) : "locked";
}

/** What the player has collected of the stamps or halls a passport asks for. */
function stepsOf(quest: PreviewQuest, done: boolean) {
  const needed = quest.type === "passport" ? limitOf(quest, "needed") : null;
  return needed === null ? null : { done: done ? needed : 0, needed };
}

function meetOf(quest: PreviewQuest) {
  const dailyCap = quest.type === "meet" ? limitOf(quest, "dailyCap") : null;
  return dailyCap === null ? null : { dailyCap, today: 0 };
}

function submissionOf({ type, config }: PreviewQuest) {
  const accepts = type === "submission" ? config["accepts"] : undefined;
  return Array.isArray(accepts)
    ? { accepts: ["text", "photo"].filter((kind) => accepts.includes(kind)) }
    : null;
}

/** The place a quest is checked at. The team's own note on it stays in the dashboard. */
function placeOf({ type, place }: PreviewQuest) {
  return type === "location" && place !== null
    ? { lat: place.lat, lng: place.lng, radiusM: place.radiusM }
    : null;
}

/** The extra points for whoever comes first; the player in the phone never did. */
function firstBonusOf({ firstBonus }: PreviewQuest) {
  if (firstBonus === null || firstBonus === undefined) return null;
  const { points, slots, left } = firstBonus;
  return { points, slots, left, mine: null };
}

/** What only some types carry; null for the others, as the server sends it. */
const extrasOf = (quest: PreviewQuest, done: boolean) => ({
  steps: stepsOf(quest, done),
  place: placeOf(quest),
  meet: meetOf(quest),
  game: quest.type === "game" ? { attemptsLeft: limitOf(quest, "attempts"), passed: done } : null,
  submission: submissionOf(quest),
  firstBonus: firstBonusOf(quest),
});

function questView(quest: PreviewQuest, lock: Lock | null, done: boolean, sample: Sample) {
  const closesAt = sampleTime(sample, quest.closesAt);
  const facts = lock === null ? questFactsSchema.parse(quest) : NO_FACTS;
  return {
    id: quest.id,
    title: textOf(quest.title),
    description: textOf(quest.description),
    type: quest.type,
    points: quest.points,
    ...(quest.type === "quiz" ? { quizMaxPoints: questionsOf(quest) * quest.points } : {}),
    repeatCap: quest.repeatCap,
    opensAt: sampleTime(sample, quest.opensAt),
    closesAt,
    done: done ? quest.repeatCap : 0,
    earned: done ? valueOf(quest) * quest.repeatCap : 0,
    verification: [...quest.verification],
    state: stateOf(quest, lock, done, sample),
    waiting: 0,
    waitingPoints: null,
    // Never one here: `isListed` leaves the live polls out.
    livePoll: false,
    skipped: quest.skipped === true,
    lock,
    item: null,
    ...facts,
    ...extrasOf(quest, done),
    communityLock: null,
    flash: quest.flash === true && closesAt !== null ? { closesAt } : null,
    boost: null,
  };
}

function categoryView(
  category: PreviewCategory,
  shown: readonly PreviewCategory[],
  done: ReadonlySet<string>,
  sample: Sample,
) {
  const first = shown.find((other) => other.id === category.unlockAfter);
  const cleared = isCleared(category, done);
  return {
    id: category.id,
    name: textOf(category.name),
    orderMode: category.orderMode,
    opensAt: sampleTime(sample, category.opensAt),
    unlockAfter:
      category.unlockAfter === null
        ? null
        : { id: category.unlockAfter, name: textOf(first?.name ?? { ar: null, en: null }) },
    bonus: {
      points: category.completionBonus,
      earned: cleared ? category.completionBonus : 0,
      settled: cleared && category.completionBonus > 0,
      item: null,
    },
    refresh: category.refresh,
    resetsAt: null,
    communityLock: null,
    boost: null,
    quests: category.quests.map((quest) =>
      questView(
        quest,
        lockOf(quest, { category, first, done, sample }),
        done.has(quest.id),
        sample,
      ),
    ),
  };
}

/** The one next quest (ADR-845): the flash quest that ends first, else the first one open. */
export function nextOf(
  quests: readonly ReturnType<typeof questView>[],
): ReturnType<typeof questView> | undefined {
  const open = quests.filter((quest) => quest.state === "open");
  const flash = open
    .filter((quest) => quest.flash !== null)
    .sort((a, b) => Date.parse(a.flash?.closesAt ?? "") - Date.parse(b.flash?.closesAt ?? ""));
  return flash[0] ?? open[0];
}

/** The categories as the player reads them, and what this player has earned from them. */
export function playerQuests(
  categories: readonly PreviewCategory[],
  on: FeatureOn,
  sample: Sample,
) {
  const shown = shownCategories(categories, on, sample);
  const done = doneQuests(shown, sample);
  const views = shown.map((category) => categoryView(category, shown, done, sample));
  const quests = views.flatMap((category) => category.quests);
  const bonuses = views.reduce((sum, category) => sum + category.bonus.earned, 0);
  return {
    categories: views,
    quests,
    next: nextOf(quests),
    score: quests.reduce((sum, quest) => sum + quest.earned, bonuses),
    /** Everything the event can pay: what the example players' scores are measured by. */
    total: shown.reduce(
      (sum, category) =>
        category.quests.reduce((all, quest) => all + valueOf(quest) * quest.repeatCap, sum) +
        category.completionBonus,
      0,
    ),
  };
}
export type PlayerQuests = ReturnType<typeof playerQuests>;
