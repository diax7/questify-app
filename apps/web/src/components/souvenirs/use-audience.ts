"use client";

import type { Language, SouvenirRule } from "@questify/shared";
import { formatNumber } from "@questify/shared";
import { useRankName } from "#src/components/results/use-rank-name.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";

/** A stage of the trail, by the name the page shows. */
export type Stage = Readonly<{ id: string; name: string }>;

/** Who gets a souvenir, in a few words: "Everyone who joined", "Finishers of Heritage", "Ranks 1 to 3". */
export function useAudience(language: Language, stages: readonly Stage[]) {
  const t = useTranslator(language);
  const rankName = useRankName(language);
  const who = ({ audience, categoryId, rankFrom, rankTo }: SouvenirRule): string => {
    const stage = stages.find(({ id }) => id === categoryId);
    if (audience === "category" && stage !== undefined) {
      return t("office.finishersOf", { name: stage.name });
    }
    return audience === "rank" && rankFrom !== null && rankTo !== null
      ? rankName({ rankFrom, rankTo })
      : t(`souvenir.${audience}`);
  };
  /** How many quests somebody has to finish for it; null when none are asked for. */
  const needs = ({ audience, targetCount }: SouvenirRule): string | null =>
    audience === "category" || audience === "all"
      ? t("souvenir.targets", { count: formatNumber(targetCount, language) })
      : null;
  return { who, needs };
}
