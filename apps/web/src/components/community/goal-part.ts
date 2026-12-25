import type { Language } from "@questify/shared";
import type { GoalForm } from "#src/components/community/use-goal-form.ts";
import type { GoalAround } from "#src/lib/goal-form.ts";

/** What every part of a goal's form takes. */
export type GoalPart = Readonly<{
  language: Language;
  form: GoalForm;
  busy: boolean;
  around: GoalAround;
  /** The rewards a step can open, by name. */
  prizes: readonly Readonly<{ id: string; name: string }>[];
}>;
