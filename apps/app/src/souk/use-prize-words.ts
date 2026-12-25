import { formatNumber, type MessageKey } from "@questify/shared";
import type { ArtName } from "#src/art/registry.ts";
import { IDEA_ART } from "#src/art/meaning.ts";
import type { LineIcon } from "#src/components/Row.tsx";
import type { RewardAction } from "#src/event/shop-api.ts";
import { whenText } from "#src/event/when.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import type { Prize } from "#src/souk/shelves.ts";

/** What a prize says beside its price: a word and its sign. */
export type PrizeState = Readonly<{
  label: string;
  tone: "good" | "calm";
  icon?: LineIcon;
  art?: ArtName;
}>;

/** What stands in the way of a prize. A shop that has not opened yet says so once for all of them. */
const SHUT: Readonly<
  Partial<Record<RewardAction, Readonly<{ word: MessageKey; icon?: LineIcon; art?: ArtName }>>>
> = {
  not_yet: { word: "shop.notYet", icon: "hourglass-outline" },
  ended: { word: "shop.ended" },
  limit: { word: "market.limit", icon: "checkmark" },
  desk_finished: { word: "shop.deskFinished" },
  community_locked: { word: "market.lock", art: IDEA_ART.locked },
  at_desk: { word: "market.desk", art: IDEA_ART.prizeDesk },
};

/** The words of a prize on the shelf. */
export function usePrizeWords(prize: Prize, clock: Readonly<{ now: number; zone: string }>) {
  const { t, language } = useI18n();
  const { reward, action, mine, gone, missing } = prize;
  const number = (value: number) => formatNumber(value, language);
  const name = textIn(reward.name, language);
  const state = ((): PrizeState | null => {
    if (mine) return { label: t("market.reserved"), tone: "good", icon: "checkmark" };
    if (gone) return null;
    if (action === "not_yet" && reward.opensAt !== null) {
      const time = whenText(reward.opensAt, clock.now, clock.zone, language);
      return {
        label: `${t("rewards.opensAt")} ${time}`,
        tone: "calm",
        icon: "hourglass-outline",
      };
    }
    const shut = SHUT[action];
    return shut === undefined ? null : { ...shut, label: t(shut.word), tone: "calm" };
  })();
  const stock = gone ? t("shop.soldOut") : t("shop.left", { count: number(reward.stockLeft) });
  const ahead = missing > 0 && !gone && (action === "too_dear" || action === "at_desk");
  const left = ahead ? t("market.remaining", { count: number(missing) }) : null;
  return { name, state, stock, left };
}
