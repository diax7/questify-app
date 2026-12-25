"use client";

import { MIN_GROUP_SIZE, formatNumber, type Language } from "@questify/shared";
import { useTranslator } from "#src/components/TermsScope.tsx";
import type { Told } from "#src/lib/told.ts";

/** A count in the paper's words; the API's own answers leave a small one out, as null. */
export function useTold(language: Language) {
  const t = useTranslator(language);
  const five = { count: formatNumber(MIN_GROUP_SIZE, language) };
  const words = {
    fewer: t("analytics.sponsor.fewer", five),
    more: t("invCampaign.count.atLeast", five),
  };
  return (count: Told | null): string =>
    typeof count === "number" ? formatNumber(count, language) : words[count ?? "fewer"];
}
