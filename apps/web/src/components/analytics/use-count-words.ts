"use client";

import { MIN_GROUP_SIZE, formatNumber, type Language } from "@questify/shared";
import { useTranslator } from "#src/components/TermsScope.tsx";

/** "120 (34%)", or only the number when there is nothing to take a share of. */
export function useShareText(language: Language) {
  const t = useTranslator(language);
  return (count: number, percent: number | null): string =>
    percent === null
      ? formatNumber(count, language)
      : t("analytics.share", {
          count: formatNumber(count, language),
          percent: formatNumber(percent, language),
        });
}

/** A count as somebody outside the team may see it: the number, or "Fewer than 5" for one to four people. */
export function useCountText(language: Language) {
  const t = useTranslator(language);
  return (count: number | null): string =>
    count === null
      ? t("analytics.sponsor.fewer", { count: formatNumber(MIN_GROUP_SIZE, language) })
      : formatNumber(count, language);
}
