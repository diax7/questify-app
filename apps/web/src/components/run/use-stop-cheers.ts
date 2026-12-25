"use client";

import type { Language } from "@questify/shared";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useConfirmation } from "#src/components/useConfirmation.tsx";

/** Ends the cheers moment that runs (the owner's, FR-1841): it asks first, because the app loses its button at once. */
export function useStopCheers(language: Language, api: string) {
  const t = useTranslator(language);
  const { busy, change } = useChange(language, api);
  const { ask, dialog } = useConfirmation(language);
  const stop = () =>
    ask({
      title: t("liveOps.stopCheersTitle"),
      body: t("liveOps.stopCheersBody"),
      confirmLabel: t("cheers.stop"),
      tone: "danger",
      run: () => change({ method: "POST", path: "/cheers/stop", payload: {} }, t("cheers.stopped")),
    });
  return { busy, stop, dialog };
}
