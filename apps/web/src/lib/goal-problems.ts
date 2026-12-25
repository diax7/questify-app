import { toInstant, type MessageKey } from "@questify/shared";
import { issuesOf, type Goal, type Measure } from "#src/lib/community.ts";
import {
  NONE,
  firstOfEach,
  range,
  type Found as FoundIn,
  type Problems,
} from "#src/lib/form-problems.ts";
import {
  openable,
  stepsOf,
  type GoalAround,
  type GoalDraft,
  type StepDraft,
} from "#src/lib/goal-form.ts";
import { errorCodeOf } from "#src/lib/sign-in-errors.ts";
import { isTime } from "#src/lib/wall-clock.ts";

/**
 * What is wrong with a community goal, field by field, by the server's own rules and before anything is sent (CW-11). What
 * the server refuses all the same is said under the field it is about.
 */

/** A field of the goal's form; what a step has carries the step's id. */
export type GoalField =
  | "title"
  | "counts"
  | "startsAt"
  | "endsAt"
  | `${"threshold" | "points" | "moment" | "opens"}:${string}`;

export type GoalProblems = Problems<GoalField>;

type Found = FoundIn<GoalField>;

const MINUTE = 60_000;
const MOST_POINTS = 100_000;

/** How far a goal can be: a sum of points, or a count of quests or players. */
const FARTHEST: Readonly<Record<Measure, number>> = {
  points: 1_000_000_000,
  completions: 1_000_000,
  players: 1_000_000,
};

const isBlank = (...texts: readonly string[]): boolean => texts.every((text) => text.trim() === "");

const titleOf = ({ titleAr, titleEn }: GoalDraft): Found =>
  isBlank(titleAr, titleEn) ? [["title", { says: "editors.goal.title" }]] : NONE;

/** The milestones stand on the way to the goal, each at a place of its own; so the goal leaves room for all of them. */
function wayOf({ measure, goal, milestones }: GoalDraft): Found {
  const farthest = FARTHEST[measure];
  const least = milestones.length + 1;
  const far = range(`threshold:${goal.id}`, goal.threshold, { min: least, max: farthest });
  const last = far.length === 0 ? goal.threshold - 1 : farthest - 1;
  return [
    ...far,
    ...milestones.flatMap(({ id, threshold }, at): Found => {
      const twice = milestones.slice(0, at).some((other) => other.threshold === threshold);
      return twice
        ? [[`threshold:${id}`, { says: "editors.goal.sameNumber" }]]
        : range(`threshold:${id}`, threshold, { min: 1, max: last });
    }),
  ];
}

function rewardOf({ id, kind, points, momentAr, momentEn, opens }: StepDraft): Found {
  switch (kind) {
    case "points":
      return range(`points:${id}`, points, { min: 1, max: MOST_POINTS });
    case "moment":
      return isBlank(momentAr, momentEn)
        ? [[`moment:${id}`, { says: "editors.goal.surprise" }]]
        : NONE;
    case "nothing":
      return NONE;
    case "unlock":
      return opens === "" ? [[`opens:${id}`, { says: "editors.goal.opens" }]] : NONE;
  }
}

const NO_NAMES = { stageName: () => "", questName: () => "" };

/** What was chosen to open and cannot be any more, because the goal counts it now or another step opens it too. */
function opensOf(draft: GoalDraft, around: GoalAround): Found {
  const { quest, category } = openable(draft, around, [], NO_NAMES);
  const there = new Set([...quest, ...category].map(({ thing }) => thing));
  const steps = stepsOf(draft).filter(({ kind, opens }) => kind === "unlock" && opens !== "");
  return steps.flatMap(({ id, opens }, at): Found => {
    if (steps.slice(0, at).some((other) => other.opens === opens)) {
      return [[`opens:${id}`, { says: "editors.goal.opensTwice" }]];
    }
    return opens.startsWith("reward:") || there.has(opens)
      ? NONE
      : [[`opens:${id}`, { says: "community.page.issue.unlockCounted" }]];
  });
}

const instantOf = (local: string, zone: string): number =>
  isTime(local) ? toInstant(local, zone).getTime() : Number.NaN;

/** Whether another goal runs at any moment from `from` to `to`. */
const meets = (others: readonly Goal[], from: number, to: number): boolean =>
  others.some(({ startsAt, endsAt }) => Date.parse(startsAt) < to && from < Date.parse(endsAt));

function startOf(from: number, around: GoalAround, now: number): MessageKey | undefined {
  if (Number.isNaN(from)) {
    return "announcements.page.issue.sendAt.required";
  }
  if (from < Date.parse(around.startsAt)) {
    return "announcements.page.issue.sendAt.beforeStart";
  }
  return from < now - MINUTE ? "editors.goal.past" : undefined;
}

function endOf(from: number, to: number, around: GoalAround): MessageKey | undefined {
  if (Number.isNaN(to)) {
    return "announcements.page.issue.sendAt.required";
  }
  if (to < from + MINUTE) {
    return "editors.goal.endAfterStart";
  }
  return to > Date.parse(around.endsAt) ? "announcements.page.issue.sendAt.afterEnd" : undefined;
}

function windowOf(draft: GoalDraft, around: GoalAround, now: number): Found {
  const from = instantOf(draft.startsAt, around.zone);
  const to = instantOf(draft.endsAt, around.zone);
  const end = endOf(from, to, around);
  const start =
    startOf(from, around, now) ??
    (end === undefined && meets(around.others, from, to) ? "editors.goal.overlap" : undefined);
  return [
    ...(start === undefined ? NONE : ([["startsAt", { says: start }]] as const)),
    ...(end === undefined ? NONE : ([["endsAt", { says: end }]] as const)),
  ];
}

/**
 * Every field of the form the server would refuse, with what to say under it. Of a goal that has started only the texts
 * can change, so only they can be wrong.
 */
export function goalProblems(
  draft: GoalDraft,
  around: GoalAround,
  { started, now }: Readonly<{ started: boolean; now: number }>,
): GoalProblems {
  const rewards = stepsOf(draft).flatMap(rewardOf);
  const found = started
    ? [...titleOf(draft), ...rewards.filter(([field]) => field.startsWith("moment:"))]
    : [
        ...titleOf(draft),
        ...wayOf(draft),
        ...rewards,
        ...opensOf(draft, around),
        ...windowOf(draft, around, now),
      ];
  return firstOfEach(found);
}

const problemsAt = (fields: readonly GoalField[], says: MessageKey): GoalProblems =>
  Object.fromEntries(fields.map((field) => [field, { says }]));

const opensFields = (draft: GoalDraft): readonly GoalField[] =>
  stepsOf(draft)
    .filter(({ kind }) => kind === "unlock")
    .map(({ id }): GoalField => `opens:${id}`);

/** The part of a step's reward each name of the server stands for. */
const REWARD_FIELDS = [
  ["reward.points", "points", "editors.goal.check"],
  ["reward.moment", "moment", "editors.goal.surprise"],
  ["reward", "opens", "community.page.issue.unlockTarget"],
] as const;

function rewardIssue(issue: string, step: StepDraft): GoalProblems | undefined {
  const known = REWARD_FIELDS.find(([name]) => issue.startsWith(name));
  return known && problemsAt([`${known[1]}:${step.id}`], known[2]);
}

/** What a milestone's part of the refusal is about: `milestones.0.reward.points`, `milestones.0.threshold`, `milestones`. */
function milestoneIssue(issue: string, { milestones, goal }: GoalDraft): GoalProblems | undefined {
  const [, at, ...rest] = issue.split(".");
  const step = milestones[Number(at ?? 0)] ?? goal;
  return (
    rewardIssue(rest.join("."), step) ?? problemsAt([`threshold:${step.id}`], "editors.goal.check")
  );
}

/** The fields the server names in one word, with what is said there. */
const WHOLE: Readonly<Record<string, readonly [GoalField, MessageKey]>> = {
  title: ["title", "editors.goal.title"],
  measure: ["counts", "editors.goal.check"],
  questId: ["counts", "editors.goal.check"],
  categoryId: ["counts", "editors.goal.check"],
  startsAt: ["startsAt", "editors.goal.check"],
  endsAt: ["endsAt", "editors.goal.check"],
};

function issueIn(issue: string, draft: GoalDraft): GoalProblems | undefined {
  if (issue.startsWith("unlock")) {
    return problemsAt(
      opensFields(draft),
      issue === "unlock_counted"
        ? "community.page.issue.unlockCounted"
        : "community.page.issue.unlockTarget",
    );
  }
  if (issue === "target") {
    return problemsAt([`threshold:${draft.goal.id}`], "editors.goal.check");
  }
  if (issue.startsWith("milestones")) {
    return milestoneIssue(issue, draft);
  }
  const known = WHOLE[issue.split(".")[0] ?? ""];
  return known === undefined ? rewardIssue(issue, draft.goal) : problemsAt([known[0]], known[1]);
}

/** What the server's refusal says about the fields of this form; undefined when it is about none of them. */
export function refusedGoal(body: unknown, draft: GoalDraft): GoalProblems | undefined {
  const code = errorCodeOf(body);
  if (code === "goal_overlap") {
    return problemsAt(["startsAt"], "editors.goal.overlap");
  }
  if (code === "unlock_taken") {
    return problemsAt(opensFields(draft), "editors.goal.opensTwice");
  }
  if (code !== "invalid_goal") {
    return undefined;
  }
  const said = Object.assign({}, ...issuesOf(body).map((issue) => issueIn(issue, draft)));
  return Object.keys(said).length === 0 ? undefined : said;
}
