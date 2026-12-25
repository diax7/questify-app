import { textOf, type Sample } from "#src/preview/sample";
import type { PreviewGoal } from "#src/preview/team";

/**
 * The event's community goal as the app reads it (`community` of `GET /v1/events/{id}/live`, `apps/api/src/plays/live.ts`):
 * running from this moment on while the event does, whenever its own hours are, because what is looked at is the goal and
 * not the clock. Everybody together is as far as the sample player is with the quests.
 */

/** Its end on the phone's clock: its own while it runs, and otherwise as if it had just begun. */
function endOf({ startsAt, endsAt }: PreviewGoal, now: number): string {
  const [starts, ends] = [Date.parse(startsAt), Date.parse(endsAt)];
  const running = now >= starts && now < ends;
  return new Date(running ? ends : now + Math.max(0, ends - starts)).toISOString();
}

type Reward = PreviewGoal["steps"][number]["reward"];

/** What a step gives, by its kind; what it opens is told by its name. */
const rewardOf = ({ kind, points, moment, target }: Reward) => ({
  kind,
  ...(points === undefined ? {} : { points }),
  ...(moment === undefined ? {} : { moment: textOf(moment) }),
  ...(target === undefined
    ? {}
    : { target: { kind: target.kind, id: target.id, name: textOf(target.name) } }),
});

export function goalBody(goal: PreviewGoal | undefined, sample: Sample, now: Date) {
  if (goal === undefined || sample.statusNow !== "live") return null;
  const progress = Math.round(goal.target * sample.done);
  return {
    goalId: goal.id,
    title: textOf(goal.title),
    measure: goal.measure,
    target: goal.target,
    progress,
    status: progress < goal.target ? "running" : "reached",
    paidTo: goal.paidTo,
    endsAt: endOf(goal, now.getTime()),
    steps: goal.steps.map(({ threshold, isGoal, reward }) => ({
      threshold,
      isGoal,
      reward: rewardOf(reward),
      reachedAt: progress < threshold ? null : now.toISOString(),
      mine: null,
    })),
    contributed: sample.done > 0,
  };
}
