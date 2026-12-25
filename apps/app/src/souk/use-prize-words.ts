import { formatNumber } from "@questify/shared";
import { shutWords, type PrizeState } from "#src/event/shut-words.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import type { Prize } from "#src/souk/shelves.ts";

/** The words of a prize on the shelf. */
export function usePrizeWords(prize: Prize, clock: Readonly<{ now: number; zone: string }>) {
  const { t, language } = useI18n();
  const { reward, action, mine, gone, missing } = prize;
  const number = (value: number) => formatNumber(value, language);
  const name = textIn(reward.name, language);
  const state = ((): PrizeState | null => {
    if (mine) return { label: t("market.reserved"), tone: "good", icon: "checkmark" };
    if (gone) return null;
    // A shop that has not opened yet says so once for all of them.
    return shutWords(action, reward.opensAt, { t, language, ...clock });
  })();
  const stock = gone ? t("shop.soldOut") : t("shop.left", { count: number(reward.stockLeft) });
  // Only points are missing for it.
  const ahead = missing > 0 && !gone && (action === "too_dear" || action === "at_desk");
  return { name, state, stock, ahead };
}
