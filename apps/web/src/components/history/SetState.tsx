"use client";

import type { ChangeSetSummary, Language } from "@questify/shared";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { Badge } from "#src/ui/Feedback.tsx";

const TONES = { open: "warning", applied: "success", closed: "neutral" } as const;

/** Where a set of prepared changes stands: it waits, it was applied, or it was closed. */
export function SetState({
  language,
  status,
}: Readonly<{ language: Language; status: ChangeSetSummary["status"] }>) {
  const t = useTranslator(language);
  return <Badge tone={TONES[status]}>{t(`changeSets.status.${status}`)}</Badge>;
}
