"use client";

import type { InvitationState, Language } from "@questify/shared";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { Badge } from "#src/ui/Feedback.tsx";

const TONES = {
  requested: "warning",
  approved: "success",
  sending: "success",
  sent: "neutral",
  cancelled: "neutral",
  refused: "danger",
} as const satisfies Record<InvitationState, "warning" | "success" | "neutral" | "danger">;

/** Where a request stands. */
export function StateBadge({
  language,
  state,
}: Readonly<{ language: Language; state: InvitationState }>) {
  const t = useTranslator(language);
  return <Badge tone={TONES[state]}>{t(`invCampaign.state.${state}`)}</Badge>;
}
