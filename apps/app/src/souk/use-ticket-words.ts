import type { MessageKey } from "@questify/shared";
import { IDEA_ART } from "#src/art/meaning.ts";
import type { ArtName } from "#src/art/registry.ts";
import { leftText } from "#src/event/countdown.ts";
import { isCollecting } from "#src/event/held-prizes.ts";
import { pickupNeedsCheck } from "#src/event/PickupPassClock.ts";
import type { MyRedemption, ShopView } from "#src/event/shop-api.ts";
import { dateText } from "#src/event/when.ts";
import { useI18n } from "#src/i18n/provider.tsx";

/** What became of a ticket that no longer waits. A code never ends. */
export function endOf({ status, kind }: Pick<MyRedemption, "status" | "kind">): MessageKey {
  switch (status) {
    case "handed_over":
      return kind === "experience" ? "souk.confirmed" : "souk.pickedUp";
    case "cancelled":
      return "souk.cancelled";
    case "expired":
      return "souk.ranOut";
    default:
      return "souk.over";
  }
}

/** The same with its date, in one line under the name of a small ticket. */
export function useEnd(
  mine: Pick<MyRedemption, "status" | "kind" | "endedAt">,
  { shop }: Pick<ShopView, "shop">,
): string {
  const { t, language } = useI18n();
  const { endedAt } = mine;
  const at = endedAt === null ? "" : dateText(endedAt, shop.desk.timeZone, language);
  return [t(endOf(mine)), at].filter(Boolean).join(" · ");
}

/** What the small piece says while the prize waits: how long, if there is an end, that it is ready, or needs a look. */
export function useSmallPiece(
  mine: MyRedemption,
  now: number,
): Readonly<{ art: ArtName; words: string }> {
  const { t, language } = useI18n();
  if (mine.status === "delivered") return { art: "reward-digital", words: t("shop.codeTitle") };
  // Still whole for a moment before it is torn: what it said when the player went to the desk.
  if (mine.status === "handed_over")
    return { art: IDEA_ART.prizeDesk, words: t("shop.collecting") };
  if (pickupNeedsCheck(mine, now)) return { art: IDEA_ART.time, words: t("market.expiring") };
  if (isCollecting(mine, now)) return { art: IDEA_ART.prizeDesk, words: t("shop.collecting") };
  if (mine.reservedUntil === null) return { art: IDEA_ART.prizeDesk, words: t("town.waiting") };
  const left = Date.parse(mine.reservedUntil) - now;
  // The last minute counts as one, so the ticket never says nothing.
  return { art: IDEA_ART.time, words: leftText(Math.max(left, 60_000), language) ?? "" };
}
