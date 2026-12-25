import { isLivePoll, toInstant, toLocalInput } from "@questify/shared";
import type { Goal, GoalStep, Measure, RewardKind, UnlockKind } from "#src/lib/community.ts";
import type { CategoryView, QuestView } from "#src/lib/quests.ts";

/**
 * A community goal as its form holds it: what counts, how far, until when, and what every step gives. What is wrong with
 * one is in `goal-problems.ts`.
 */

/** A quest, a stage or a prize of the event as `kind:id`; empty for none. */
export type Thing = "" | `${UnlockKind}:${string}`;

export type RewardDraft = Readonly<{
  kind: RewardKind;
  points: number;
  momentAr: string;
  momentEn: string;
  /** What it opens for everyone. */
  opens: Thing;
}>;

/** A milestone or the goal itself: how far, and what it gives. Its id is the form's own and is never sent. */
export type StepDraft = RewardDraft & Readonly<{ id: string; threshold: number }>;

export type GoalDraft = Readonly<{
  titleAr: string;
  titleEn: string;
  measure: Measure;
  /** The one quest or stage that counts; empty for all of them. */
  counts: Thing;
  /** Both in the event's own time (`datetime-local`). */
  startsAt: string;
  endsAt: string;
  paidTo: Goal["paidTo"];
  goal: StepDraft;
  milestones: readonly StepDraft[];
}>;

/** What the form needs to know of the event: its time, and what else is in it. */
export type GoalAround = Readonly<{
  zone: string;
  startsAt: string;
  endsAt: string;
  /** The event's other goals: one runs at a time, and each thing is opened by one of them. */
  others: readonly Goal[];
  stages: readonly CategoryView[];
}>;

/** The most milestones a goal has before it is reached (FR-246), and the most goals an event holds. */
export const MAX_MILESTONES = 5;
export const MAX_GOALS = 20;

const MINUTE = 60_000;
const START_IN = 10 * MINUTE;
const LASTS = 60 * MINUTE;
const FIRST_POINTS = 20;

/** The zone of times that nobody reads. */
const STORED_ZONE = "UTC";

export const thingOf = (kind: UnlockKind, id: string): Thing => `${kind}:${id}`;

/** The kind and the id of a thing, as the server and the player's app name what a step opens. */
export function partsOf(thing: Thing): Readonly<{ kind: string; id: string }> {
  const at = thing.indexOf(":");
  return { kind: thing.slice(0, at), id: thing.slice(at + 1) };
}

/** The id a thing stands for when it is of this kind. */
export const idIn = (thing: Thing, kind: UnlockKind): string | null =>
  thing.startsWith(`${kind}:`) ? partsOf(thing).id : null;

const NO_REWARD: RewardDraft = {
  kind: "nothing",
  points: Number.NaN,
  momentAr: "",
  momentEn: "",
  opens: "",
};

const newId = (): string => crypto.randomUUID();

const nextMinute = (at: number): number => Math.ceil(at / MINUTE) * MINUTE;

/**
 * When a new goal can run: the first free time of this length once the event has begun, because one runs at a time. With
 * no time left beside the others it begins soon, and the form says what stands in its way.
 */
function firstWindow({ zone, startsAt, endsAt, others }: GoalAround, now: number, lasts = LASTS) {
  const soon = nextMinute(Math.max(now + START_IN, Date.parse(startsAt)));
  const over = Date.parse(endsAt);
  let free = soon;
  for (const goal of others.toSorted((one, other) => one.startsAt.localeCompare(other.startsAt))) {
    if (Date.parse(goal.startsAt) < free + lasts) {
      free = Math.max(free, nextMinute(Date.parse(goal.endsAt)));
    }
  }
  const from = free < over ? free : soon;
  const local = (at: number) => toLocalInput(new Date(at), zone);
  return { startsAt: local(from), endsAt: local(Math.max(from, Math.min(from + lasts, over))) };
}

/** The form of a new goal. */
export const newGoal = (around: GoalAround, now: number): GoalDraft => ({
  titleAr: "",
  titleEn: "",
  measure: "points",
  counts: "",
  ...firstWindow(around, now),
  paidTo: "contributors",
  goal: { ...NO_REWARD, id: newId(), threshold: Number.NaN, kind: "points", points: FIRST_POINTS },
  milestones: [],
});

function stepDraftOf({ threshold, reward }: GoalStep): StepDraft {
  const { kind, points, moment, unlock } = reward;
  return {
    id: newId(),
    threshold,
    kind,
    points: points ?? Number.NaN,
    momentAr: moment?.ar ?? "",
    momentEn: moment?.en ?? "",
    opens: unlock === null ? "" : thingOf(unlock.kind, unlock.id),
  };
}

const countsOf = ({ questId, categoryId }: Goal): Thing =>
  questId !== null
    ? thingOf("quest", questId)
    : categoryId !== null
      ? thingOf("category", categoryId)
      : "";

/** The form of a goal that is there. */
export function goalDraftOf(goal: Goal, zone: string): GoalDraft {
  const last = goal.steps.find(({ isGoal }) => isGoal);
  const local = (at: string) => toLocalInput(new Date(at), zone);
  return {
    titleAr: goal.title.ar ?? "",
    titleEn: goal.title.en ?? "",
    measure: goal.measure,
    counts: countsOf(goal),
    startsAt: local(goal.startsAt),
    endsAt: local(goal.endsAt),
    paidTo: goal.paidTo,
    goal:
      last === undefined
        ? { ...NO_REWARD, id: newId(), threshold: goal.target }
        : stepDraftOf(last),
    milestones: goal.steps.filter(({ isGoal }) => !isGoal).map(stepDraftOf),
  };
}

const again = (step: StepDraft): StepDraft => ({ ...step, opens: "" });

/**
 * The form of a new goal like one that is there, in the next free time of that length. What its steps open is chosen
 * again, because each thing is opened by one goal.
 */
export function goalLike(like: Goal, around: GoalAround, now: number): GoalDraft {
  const { goal, milestones, ...draft } = goalDraftOf(like, around.zone);
  const lasts = Date.parse(like.endsAt) - Date.parse(like.startsAt);
  return {
    ...draft,
    ...firstWindow(around, now, lasts),
    goal: again(goal),
    milestones: milestones.map(again),
  };
}

type Steps = Pick<GoalDraft, "goal" | "milestones">;

/** One milestone more, in the middle of the longest way without one; without a number while the goal has none. */
export function newMilestone({ goal, milestones }: Steps): StepDraft {
  const marks = [0, ...milestones.map(({ threshold }) => threshold), goal.threshold]
    .filter((mark) => Number.isFinite(mark) && mark >= 0 && mark <= goal.threshold)
    .toSorted((one, other) => one - other);
  let [from, to] = [0, 0];
  for (const [at, mark] of marks.entries()) {
    const before = marks[at - 1] ?? mark;
    if (mark - before > to - from) {
      [from, to] = [before, mark];
    }
  }
  const middle = Math.round((from + to) / 2);
  return { ...NO_REWARD, id: newId(), threshold: to - from < 2 ? Number.NaN : middle };
}

/** Every step of the form: the milestones, then the goal itself. */
export const stepsOf = ({ goal, milestones }: Steps): readonly StepDraft[] => [...milestones, goal];

/** Whether any step pays points: only then somebody has to be chosen who gets them. */
export const paysPoints = (steps: Steps): boolean =>
  stepsOf(steps).some(({ kind }) => kind === "points");

const text = (typed: string): string | undefined => typed.trim() || undefined;

function rewardBody({ kind, points, momentAr, momentEn, opens }: RewardDraft) {
  switch (kind) {
    case "points":
      return { kind, points };
    case "moment":
      return { kind, moment: { ar: text(momentAr), en: text(momentEn) } };
    case "nothing":
      return { kind };
    case "unlock":
      return { kind, target: partsOf(opens) };
  }
}

/** What is sent for a new goal, or for all of one that has not started. */
export function goalBodyOf(draft: GoalDraft, zone: string): Record<string, unknown> {
  // Points come from everywhere: they are never those of one quest.
  const counts = draft.measure === "points" ? "" : draft.counts;
  const instant = (local: string) => toInstant(local, zone).toISOString();
  return {
    title: { ar: text(draft.titleAr), en: text(draft.titleEn) },
    measure: draft.measure,
    questId: idIn(counts, "quest"),
    categoryId: idIn(counts, "category"),
    target: draft.goal.threshold,
    startsAt: instant(draft.startsAt),
    endsAt: instant(draft.endsAt),
    paidTo: draft.paidTo,
    reward: rewardBody(draft.goal),
    milestones: draft.milestones.map((step) => ({
      threshold: step.threshold,
      reward: rewardBody(step),
    })),
  };
}

/**
 * What is sent for a goal that has started: all of it as it is stored, with its texts as they are typed now. What else
 * was typed before it started is left out, because it can change no more.
 */
export function startedBodyOf(draft: GoalDraft, goal: Goal): Record<string, unknown> {
  const stored = goalDraftOf(goal, STORED_ZONE);
  const typed = new Map(stepsOf(draft).map((step) => [step.threshold, step]));
  const withTexts = (step: StepDraft): StepDraft => {
    const { momentAr, momentEn } = typed.get(step.threshold) ?? step;
    return { ...step, momentAr, momentEn };
  };
  const { titleAr, titleEn } = draft;
  const milestones = stored.milestones.map(withTexts);
  const body = { ...stored, titleAr, titleEn, goal: withTexts(stored.goal), milestones };
  // To the second, where a form has only minutes.
  const { startsAt, endsAt } = goal;
  return { ...goalBodyOf(body, STORED_ZONE), startsAt, endsAt };
}

type Counted = Readonly<{ quest: string | null; stage: string | null }>;

const stageOf = (stages: readonly CategoryView[], questId: string | null): string | null =>
  stages.find(({ quests }) => quests.some(({ id }) => id === questId))?.id ?? null;

/** The quest a goal counts, and the stage: its own, or the one its quest stands in. */
const countedBy = (
  questId: string | null,
  categoryId: string | null,
  stages: readonly CategoryView[],
): Counted => ({ quest: questId, stage: categoryId ?? stageOf(stages, questId) });

const countedIn = ({ measure, counts }: GoalDraft, stages: readonly CategoryView[]): Counted =>
  measure === "points"
    ? { quest: null, stage: null }
    : countedBy(idIn(counts, "quest"), idIn(counts, "category"), stages);

/** What the event's other goals open already; with `waiting`, only what is still locked for it. */
const openedBy = (others: readonly Goal[], waiting = false): ReadonlySet<Thing> =>
  new Set(
    others
      .flatMap(({ steps }) => steps)
      .filter(({ reachedAt }) => !waiting || reachedAt === null)
      .flatMap(({ reward: { unlock } }) =>
        unlock === null ? [] : [thingOf(unlock.kind, unlock.id)],
      ),
  );

/** One of the event's things to choose from. A taken one stands there, so nobody looks for it, and cannot be chosen. */
export type Choice = Readonly<{ thing: Thing; name: string; taken: boolean }>;

type Naming = Readonly<{
  stageName: (stage: CategoryView) => string;
  questName: (quest: QuestView) => string;
}>;

/** The stages and quests a goal can count. What another goal still keeps locked could never move it. */
export function countable(
  { stages, others }: Pick<GoalAround, "stages" | "others">,
  { stageName, questName }: Naming,
): Readonly<{ stages: readonly Choice[]; quests: readonly Choice[] }> {
  const locked = openedBy(others, true);
  const one = (thing: Thing, name: string) => ({ thing, name, taken: locked.has(thing) });
  return {
    stages: stages.map((stage) => one(thingOf("category", stage.id), stageName(stage))),
    quests: stages.flatMap(({ quests }) =>
      quests.map((quest) => one(thingOf("quest", quest.id), questName(quest))),
    ),
  };
}

/**
 * What a step can open (T-306c, ADR-227): never a live poll, which the team opens itself; never what this goal or
 * another one that is not over counts, for it could then never move. What another goal opens is taken.
 */
export function openable(
  draft: GoalDraft,
  { stages, others }: Pick<GoalAround, "stages" | "others">,
  prizes: readonly Readonly<{ id: string; name: string }>[],
  naming: Naming,
): Readonly<Record<UnlockKind, readonly Choice[]>> {
  const taken = openedBy(others);
  const counted = [
    countedIn(draft, stages),
    ...others
      .filter(({ finalAt }) => finalAt === null)
      .map(({ questId, categoryId }) => countedBy(questId, categoryId, stages)),
  ];
  const free = (kind: keyof Counted, id: string) => counted.every((one) => one[kind] !== id);
  const one = (kind: UnlockKind, id: string, name: string) => {
    const thing = thingOf(kind, id);
    return { thing, name, taken: taken.has(thing) };
  };
  return {
    quest: stages.flatMap(({ quests }) =>
      quests
        .filter(({ id, type, config }) => !isLivePoll(type, config) && free("quest", id))
        .map((quest) => one("quest", quest.id, naming.questName(quest))),
    ),
    category: stages
      .filter(({ id }) => free("stage", id))
      .map((stage) => one("category", stage.id, naming.stageName(stage))),
    reward: prizes.map(({ id, name }) => one("reward", id, name)),
  };
}
