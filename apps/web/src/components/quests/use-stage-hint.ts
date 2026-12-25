"use client";

import { formatNumber, type Language } from "@questify/shared";
import type { ReactNode } from "react";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useRefusal } from "#src/components/organizer/use-refusal.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { hintPreviewOf } from "#src/lib/hint.ts";
import { requestJson } from "#src/lib/post-json.ts";
import type { CategoryView } from "#src/lib/quests.ts";
import { useToast } from "#src/ui/Toast.tsx";

/**
 * The hint that shows a hidden stage to everybody who has not found it yet (T-501g, FR-238). It first counts who would be
 * told and asks with that number; when there is nobody, or the last hint is still on its way, it only says so.
 */
export function useStageHint(
  language: Language,
  api: string,
  live: boolean,
): Readonly<{ hint: (stage: CategoryView) => void; dialog: ReactNode }> {
  const t = useTranslator(language);
  const refuse = useRefusal(language);
  const { say } = useToast();
  const { change } = useChange(language, api);
  const { ask, dialog } = useConfirmation(language);
  const hint = async ({ id }: CategoryView): Promise<void> => {
    const path = `/categories/${id}/hint`;
    const answer = await requestJson("GET", `${api}${path}`);
    const preview = answer.ok ? hintPreviewOf(answer.body) : undefined;
    if (preview === undefined) {
      refuse(answer);
      return;
    }
    const { members, pending } = preview;
    if (pending || members === 0) {
      say(t(pending ? "quests.hint.pending" : "quests.hint.nobody"));
      return;
    }
    const told = t("quests.hint.body", { count: formatNumber(members, language) });
    ask({
      title: t("quests.hint.title"),
      // Before the event only the rehearsal's own accounts hear of it.
      body: live ? told : `${told} ${t("quests.hint.rehearsal")}`,
      confirmLabel: t("quests.hint.confirm"),
      run: () => change({ method: "POST", path, payload: {} }, t("quests.hint.sent")),
    });
  };
  return { hint: (stage) => void hint(stage), dialog };
}
