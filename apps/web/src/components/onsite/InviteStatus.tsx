"use client";

import type { Language } from "@questify/shared";
import { useTranslator } from "#src/components/TermsScope.tsx";
import type { InviteView } from "#src/lib/operators.ts";
import { handleIn } from "#src/lib/players.ts";
import { Badge } from "#src/ui/Feedback.tsx";

const TONE = {
  open: "info",
  claimed: "success",
  revoked: "neutral",
  expired: "neutral",
} as const satisfies Record<InviteView["status"], string>;

/** Where a code or an invite stands: not used yet, who used it, cancelled, or too old. */
export function InviteStatus({
  language,
  invite: { status, claimedBy },
}: Readonly<{ language: Language; invite: InviteView }>) {
  const t = useTranslator(language);
  const name = handleIn(claimedBy?.username ?? null, language);
  return (
    <Badge tone={TONE[status]}>
      {status === "claimed"
        ? t("operators.status.claimed", { name })
        : t(`operators.status.${status}`)}
    </Badge>
  );
}
