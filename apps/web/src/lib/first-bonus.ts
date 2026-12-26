import { formatNumber, type Language } from "@questify/shared";
import type { translatorFor } from "#src/lib/language.ts";

/** How many of the first players can still have a quest's bonus: "First 50: 12 left", and for a bonus of one "The first". */
export function bonusLeft(
  { slots, left }: Readonly<{ slots: number; left: number }>,
  t: ReturnType<typeof translatorFor>,
  language: Language,
): string {
  const still = formatNumber(left, language);
  return slots === 1
    ? t("studio.firstOne", { left: still })
    : t("builder.firstBonus.listLeft", { slots: formatNumber(slots, language), left: still });
}
