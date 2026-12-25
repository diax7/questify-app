"use client";

import type { Language } from "@questify/shared";
import type { ReactNode } from "react";
import { useAgreed, type Question } from "#src/components/console/use-agreed.ts";
import { useChange } from "#src/components/organizer/use-change.ts";
import { revertPath, rowPath } from "#src/lib/console-catalog.ts";
import { translatorFor } from "#src/lib/language.ts";
import { useToast } from "#src/ui/Toast.tsx";

const NOTHING_TO_ASK: Question = () => undefined;

/**
 * Puts back what the last change to one row of the catalog replaced. Where that would pay players, `question` asks first
 * (`useAgreed`).
 */
export function useRowBack(
  language: Language,
  api: string,
  reload: () => Promise<void>,
): Readonly<{ back: (id: string, question?: Question) => void; dialog: ReactNode }> {
  const { say } = useToast();
  const { own, start, dialog } = useAgreed(language);
  const { send } = useChange(language, "", own);
  const back = (id: string, question: Question = NOTHING_TO_ASK) =>
    void start(question, async (agreed) => {
      const path = revertPath(rowPath(api, id));
      const payload = agreed ? { confirmed: true } : {};
      if ((await send({ method: "POST", path, payload })) !== null) {
        say(translatorFor(language)("console.catalog.reverted"));
        await reload();
      }
    });
  return { back, dialog };
}
