"use client";

import type { Language } from "@questify/shared";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { translatorFor } from "#src/lib/language.ts";
import { useLeaveGuard } from "#src/lib/use-leave-guard.ts";

/**
 * Protects a page's draft on an in-app link, the Back button and a tab reload; the browser itself asks about a reload.
 * `across` are the paths of sister pages that share the draft, between which nothing is asked.
 */
export function DraftGuard({
  language,
  dirty,
  across,
}: Readonly<{ language: Language; dirty: boolean; across?: readonly string[] | undefined }>) {
  const t = translatorFor(language);
  const { ask, dialog } = useConfirmation(language);
  const discard = (leave: () => void) =>
    ask({
      title: t("setup.unsaved.title"),
      body: t("common.unsavedBody"),
      confirmLabel: t("setup.unsaved.confirm"),
      tone: "danger",
      run: leave,
    });
  useLeaveGuard(dirty, discard, "page", across);
  return dialog;
}
