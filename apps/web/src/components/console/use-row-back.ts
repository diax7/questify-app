"use client";

import type { Language } from "@questify/shared";
import type { ReactNode } from "react";
import { useAgreed, type Question } from "#src/components/console/use-agreed.ts";
import { useUnchanged, type Source } from "#src/components/console/use-unchanged.ts";
import { useChange } from "#src/components/organizer/use-change.ts";
import { revertPath, rowPath } from "#src/lib/console-catalog.ts";
import { translatorFor } from "#src/lib/language.ts";
import { useToast } from "#src/ui/Toast.tsx";

const NOTHING_TO_ASK: Question = () => undefined;

/** The rows of the catalog, and what of one row its form changes: that is looked at again right before it is changed. */
export type Rows<Row> = Pick<Source<readonly Row[]>, "path" | "read"> &
  Readonly<{ holds: (id: string) => (rows: readonly Row[]) => unknown }>;

/**
 * Puts back what the last change to one row of the catalog replaced. The server takes the last one whoever made it, so
 * nothing goes back unless the row still stands as in `known`, where it was seen. Where going back would pay players,
 * `question` asks first (`useAgreed`).
 */
export function useRowBack<Row>(
  language: Language,
  { path, read, holds }: Rows<Row>,
  refresh: () => Promise<void>,
): Readonly<{
  back: (id: string, known: readonly Row[], question?: Question) => void;
  dialog: ReactNode;
}> {
  const { say } = useToast();
  const { own, start, dialog } = useAgreed(language);
  const { send } = useChange(language, "", own);
  const unchanged = useUnchanged(language);
  const back = (id: string, known: readonly Row[], question: Question = NOTHING_TO_ASK) =>
    void start(question, async (agreed) => {
      if ((await unchanged({ path, read, known, renew: refresh }, holds(id))) === null) {
        return;
      }
      const payload = agreed ? { confirmed: true } : {};
      const asked = { method: "POST", path: revertPath(rowPath(path, id)), payload } as const;
      if ((await send(asked)) !== null) {
        say(translatorFor(language)("console.catalog.reverted"));
        await refresh();
      }
    });
  return { back, dialog };
}
