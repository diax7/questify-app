"use client";

import type { Language } from "@questify/shared";
import type { ReactNode } from "react";
import { useChange, type Change } from "#src/components/organizer/use-change.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useConfirmation } from "#src/components/useConfirmation.tsx";

/**
 * A change players would see at once: while people play it asks first and goes out confirmed; before that it is saved with
 * one press, and its message can take it back.
 */
export function useAskedChange(
  language: Language,
  api: string,
  live: boolean,
): Readonly<{ busy: boolean; apply: (asked: Change, back: Change) => void; dialog: ReactNode }> {
  const t = useTranslator(language);
  const { busy, change } = useChange(language, api);
  const { ask, dialog } = useConfirmation(language);
  const apply = (asked: Change, back: Change) => {
    if (!live) {
      void change(asked, undefined, () => void change(back));
      return;
    }
    ask({
      title: t("quests.liveTitle"),
      body: t("quests.liveBody"),
      confirmLabel: t("studio.save.forPlayers"),
      run: () => change({ ...asked, payload: { ...asked.payload, confirm: true } }),
    });
  };
  return { busy, apply, dialog };
}
