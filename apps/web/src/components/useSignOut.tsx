"use client";

import type { Language } from "@questify/shared";
import { useState, type ReactNode } from "react";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { describeProblem } from "#src/lib/sign-in-errors.ts";
import { translatorFor } from "#src/lib/language.ts";
import { Notice } from "#src/ui/Feedback.tsx";
import styles from "#src/ui/shell.module.css";

/**
 * Ends the session, once the person has said so. `ask` opens the question; `parts` holds the question and, when it could
 * not be done, a notice under the top bar. Draw `parts` once, outside whatever closes when `ask` is pressed.
 */
export function useSignOut(language: Language): Readonly<{ ask: () => void; parts: ReactNode }> {
  const t = translatorFor(language);
  const [problem, setProblem] = useState<string | null>(null);
  const confirmation = useConfirmation(language);

  const signOut = async (): Promise<void> => {
    setProblem(null);
    try {
      const response = await fetch("/v1/staff/auth/sign-out", { method: "POST" });
      if (response.ok || response.status === 401) {
        window.location.assign(`/${language}/sign-in`);
        return;
      }
      setProblem(describeProblem(await response.json().catch(() => undefined), language, t).text);
    } catch {
      setProblem(t("error.network"));
    }
  };

  return {
    ask: () =>
      confirmation.ask({
        title: t("confirm.signOut.title"),
        body: t("confirm.signOut.body"),
        confirmLabel: t("staff.signOut"),
        run: signOut,
      }),
    parts: (
      <>
        {confirmation.dialog}
        {problem === null ? null : (
          <div className={styles.signOutProblem}>
            <Notice tone="danger" role="alert">
              {problem}
            </Notice>
          </div>
        )}
      </>
    ),
  };
}
