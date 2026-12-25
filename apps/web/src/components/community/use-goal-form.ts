"use client";

import type { Language } from "@questify/shared";
import { useState } from "react";
import { useProblems } from "#src/components/organizer/use-problems.ts";
import {
  goalDraftOf,
  goalLike,
  newGoal,
  type GoalAround,
  type GoalDraft,
  type RewardDraft,
  type StepDraft,
} from "#src/lib/goal-form.ts";
import type { GoalStart } from "#src/lib/goal-open.ts";
import { goalProblems, refusedGoal } from "#src/lib/goal-problems.ts";
import { useNow } from "#src/lib/use-now.ts";

function firstDraft({ goal, like }: GoalStart, around: GoalAround): GoalDraft {
  if (goal !== null) {
    return goalDraftOf(goal, around.zone);
  }
  return like === null ? newGoal(around, Date.now()) : goalLike(like, around, Date.now());
}

const changed = (step: StepDraft, id: string, change: Partial<StepDraft>): StepDraft =>
  step.id === id ? { ...step, ...change } : step;

/** The form of one community goal as it is typed. */
export function useGoalForm(language: Language, start: GoalStart, around: GoalAround) {
  const [before] = useState(() => firstDraft(start, around));
  const [draft, setDraft] = useState(before);
  const now = useNow() ?? 0;
  const started = start.goal?.started === true;
  const problems = useProblems(
    language,
    draft,
    goalProblems(draft, around, { started, now }),
    (body) => refusedGoal(body, draft),
  );
  const set = (patch: Partial<GoalDraft>) => setDraft((typed) => ({ ...typed, ...patch }));
  return {
    ...problems,
    draft,
    dirty: JSON.stringify(draft) !== JSON.stringify(before),
    /** It runs or is over: only its texts can still change. */
    started,
    set,
    /** Changes one step, a milestone or the goal itself, by its id. */
    setStep: (id: string, change: Partial<RewardDraft & Pick<StepDraft, "threshold">>) =>
      setDraft((typed) => ({
        ...typed,
        goal: changed(typed.goal, id, change),
        milestones: typed.milestones.map((step) => changed(step, id, change)),
      })),
  };
}

export type GoalForm = ReturnType<typeof useGoalForm>;
