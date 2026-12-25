"use client";

import { formatNumber, type Language } from "@questify/shared";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { rankLabel, type Prize } from "#src/lib/prizes.ts";

/** The places a prize is for, in words: "Rank 1", "Ranks 4 to 10". */
export function useRankName(
  language: Language,
): (prize: Pick<Prize, "rankFrom" | "rankTo">) => string {
  const t = useTranslator(language);
  return (prize) => {
    const { key, values } = rankLabel(prize);
    return t(
      key,
      Object.fromEntries(
        Object.entries(values).map(([name, value]) => [name, formatNumber(value, language)]),
      ),
    );
  };
}
