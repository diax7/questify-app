"use client";

import type { Language } from "@questify/shared";
import { useState } from "react";
import type { OwnWords } from "#src/components/organizer/use-refusal.ts";
import { invalidKey, refusalOf, type QuestifyField } from "#src/lib/console-questify.ts";
import { translatorFor } from "#src/lib/language.ts";

/** What is wrong in the form of a Questify quest or campaign, under its fields: found before it is sent, or by the API. */
export function useQuestProblems(language: Language): Readonly<{
  problems: Readonly<Partial<Record<QuestifyField, string>>>;
  /** Marks every field a check found wrong. */
  mark: (fields: readonly QuestifyField[]) => void;
  clear: () => void;
  /** The form's words for a refusal; null when they stand under the field it is about. */
  own: OwnWords;
}> {
  const t = translatorFor(language);
  const [problems, setProblems] = useState<Partial<Record<QuestifyField, string>>>({});
  return {
    problems,
    mark: (fields) =>
      setProblems(Object.fromEntries(fields.map((name) => [name, t(invalidKey(name))]))),
    clear: () => setProblems({}),
    own: (body) => {
      const refusal = refusalOf(body);
      if (refusal?.field === undefined) {
        return refusal === undefined ? undefined : t(refusal.key);
      }
      setProblems({ [refusal.field]: t(refusal.key) });
      return null;
    },
  };
}
