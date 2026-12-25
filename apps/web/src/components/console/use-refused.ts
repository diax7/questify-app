"use client";

import type { Language } from "@questify/shared";
import { useState } from "react";
import type { OwnWords } from "#src/components/organizer/use-refusal.ts";
import { translatorFor } from "#src/lib/language.ts";
import { describeProblem, errorCodeOf } from "#src/lib/sign-in-errors.ts";

/**
 * What the API finds wrong with one field of a dialog, said under that field and nowhere else. `codes` are the refusals
 * that are about it, `own` goes to `useChange`, and `forget` runs when somebody types in it again. `words` says a refusal
 * better than the API can, which does not know what the field is about.
 */
export function useRefused(
  language: Language,
  codes: readonly string[],
  words: Readonly<Record<string, string>> = {},
): Readonly<{ refused: string | null; own: OwnWords; forget: () => void }> {
  const [refused, setRefused] = useState<string | null>(null);
  const own: OwnWords = (body) => {
    const code = errorCodeOf(body) ?? "";
    if (!codes.includes(code)) {
      return undefined;
    }
    setRefused(words[code] ?? describeProblem(body, language, translatorFor(language)).text);
    return null;
  };
  return { refused, own, forget: () => setRefused(null) };
}
