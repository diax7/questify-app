"use client";

import type { Language } from "@questify/shared";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { STATUS_KEYS, type Goal } from "#src/lib/community.ts";
import { Badge } from "#src/ui/Feedback.tsx";

const TONES = {
  scheduled: "info",
  running: "success",
  reached: "success",
  missed: "neutral",
} as const satisfies Record<Goal["status"], string>;

/** Whether a goal is still to come, runs, was reached or was missed. */
export function GoalState({ language, goal }: Readonly<{ language: Language; goal: Goal }>) {
  const t = useTranslator(language);
  return <Badge tone={TONES[goal.status]}>{t(STATUS_KEYS[goal.status])}</Badge>;
}
