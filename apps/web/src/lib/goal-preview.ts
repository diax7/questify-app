import type { PreviewTeam } from "@questify/shared";
import { partsOf, thingOf, type GoalDraft, type StepDraft } from "#src/lib/goal-form.ts";
import { typedText, typedTime } from "#src/lib/typed-preview.ts";

/**
 * The community goal somebody writes, as the live phone beside its form shows it: on Home and running, whatever hides it
 * in the event or keeps it for later, because what is looked at is this one card (ruling R29).
 */

type PreviewGoal = NonNullable<PreviewTeam["goal"]>;
type Reward = PreviewGoal["steps"][number]["reward"];
type Names = ReadonlyMap<string, PreviewTeam["event"]["name"]>;

/** Everything of the event a step can open, by its name. */
const namesIn = ({ categories, rewards }: PreviewTeam): Names =>
  new Map([
    ...categories.map(({ id, name }) => [thingOf("category", id), name] as const),
    ...categories.flatMap(({ quests }) =>
      quests.map(({ id, title }) => [thingOf("quest", id), title] as const),
    ),
    ...rewards.map(({ id, name }) => [thingOf("reward", id), name] as const),
  ]);

/** What a step gives as far as it is typed; the app has words of its own for what is still missing. */
function rewardOf({ kind, points, momentAr, momentEn, opens }: StepDraft, names: Names): Reward {
  const moment = typedText(momentAr, momentEn);
  const name = names.get(opens);
  const written = moment.ar !== null || moment.en !== null;
  return {
    kind,
    ...(kind === "points" ? { points: Number.isFinite(points) ? points : 0 } : {}),
    ...(kind === "moment" && written ? { moment } : {}),
    ...(kind === "unlock" && name !== undefined ? { target: { ...partsOf(opens), name } } : {}),
  };
}

/** The milestones that have a place on the way already, each at a number of its own, from the first to the last. */
function onTheWay({ milestones }: GoalDraft, target: number): readonly StepDraft[] {
  const at = new Map(
    milestones
      .filter(({ threshold }) => Number.isInteger(threshold) && threshold > 0 && threshold < target)
      .map((step) => [step.threshold, step] as const),
  );
  return [...at.values()].toSorted((one, other) => one.threshold - other.threshold);
}

function previewGoal(id: string, draft: GoalDraft, team: PreviewTeam): PreviewGoal {
  const { goal, titleAr, titleEn, measure, paidTo, startsAt, endsAt } = draft;
  const { event } = team;
  const target = Number.isInteger(goal.threshold) ? Math.max(0, goal.threshold) : 0;
  const names = namesIn(team);
  return {
    id,
    title: typedText(titleAr, titleEn),
    measure,
    target,
    startsAt: typedTime(startsAt, event.timezone) ?? event.startsAt,
    endsAt: typedTime(endsAt, event.timezone) ?? event.endsAt,
    paidTo,
    steps: [
      ...onTheWay(draft, target).map((step) => ({
        threshold: step.threshold,
        isGoal: false,
        reward: rewardOf(step, names),
      })),
      { threshold: target, isGoal: true, reward: rewardOf(goal, names) },
    ],
  };
}

/** The part of Home that holds the goal. */
const PLACE = "live";

/** The goal stands first of what the organizer orders on Home: the fewest steps down to it. */
const shownOnHome = (look: PreviewTeam["look"]): PreviewTeam["look"] => {
  const { hidden, order } = look.layout.home;
  const home = {
    order: [PLACE, ...order.filter((block) => block !== PLACE)],
    hidden: hidden.filter((block) => block !== PLACE),
  } as const;
  return { ...look, layout: { ...look.layout, home } };
};

/** The event with the goal somebody writes laid over it. */
export function withGoal(team: PreviewTeam, id: string, draft: GoalDraft): PreviewTeam {
  return {
    ...team,
    features: team.features.map((feature) =>
      feature.key === "community" ? { ...feature, state: "on" } : feature,
    ),
    look: shownOnHome(team.look),
    goal: previewGoal(id, draft, team),
  };
}
