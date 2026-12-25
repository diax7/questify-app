import { EXPEDITION as c, formatNumber, type MessageKey } from "@questify/shared";
import type { ReactNode } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { Meter } from "#src/components/Meter.tsx";
import { RoundButton } from "#src/components/RoundButton.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { leftText, spanText } from "#src/event/countdown.ts";
import { PresentedBy } from "#src/event/PresentedBy.tsx";
import type { RewardAction, ShopReward, ShopView } from "#src/event/shop-api.ts";
import { unlockLine } from "#src/event/unlock.ts";
import { useSponsors } from "#src/event/useSponsors.ts";
import { whenText } from "#src/event/when.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { ReportButton } from "#src/questify/ReportButton.tsx";
import { Framed } from "#src/souk/Framed.tsx";
import { DeskLines, Line } from "#src/souk/Line.tsx";
import { PriceTag } from "#src/souk/PriceTag.tsx";
import type { Prize } from "#src/souk/shelves.ts";

type Shown = Readonly<{ prize: Prize; view: ShopView; now: number }>;

/** The width of a sheet's inside, and how high a picture may be there. */
export function useShowcase(): Readonly<{ width: number; height: number }> {
  const { width, height } = useWindowDimensions();
  return { width: Math.min(width, 600) - 36, height: height < 720 ? 132 : 196 };
}

const TAGS = ["limited", "popular", "new"] as const;

/** The prize in its frame, with its marks and the flag that makes it the player's goal. */
function Showcase({ prize, pin }: Readonly<{ prize: Prize; pin: ReactNode }>) {
  const { t } = useI18n();
  const { reward } = prize;
  return (
    <Framed prize={prize} {...useShowcase()}>
      <View style={s.tags}>
        {TAGS.filter((tag) => reward.tags[tag]).map((tag) => (
          <Tag key={tag} raised tone="hot" label={t(`rewards.tag.${tag}`)} />
        ))}
      </View>
      <View style={s.pin}>{pin}</View>
    </Framed>
  );
}

/** What stands in the way of a prize. One that opens later says when in a line of its own, and a high price in its meter. */
const HURDLES: Readonly<Partial<Record<RewardAction, MessageKey>>> = {
  shop_closed: "shop.notOpen",
  ended: "shop.ended",
  limit: "shop.limit",
  desk_finished: "shop.deskFinished",
};

function useHurdle({ prize: { reward, action, gone, mine }, view }: Shown): string | null {
  const { t, language } = useI18n();
  if (mine) return null;
  if (gone) return t("shop.soldOut");
  if (action === "community_locked" && reward.communityLock !== null) {
    const { key, values } = unlockLine(reward.communityLock, language, view.shop.desk.timeZone);
    return t(key, values);
  }
  const key = HURDLES[action];
  return key === undefined ? null : t(key);
}

/** From when and until when it can be had, how many are left, and how many of it the player holds (FR-501 to FR-503). */
function Window({ prize: { reward, gone }, view, now }: Shown) {
  const { t, language } = useI18n();
  const number = (value: number) => formatNumber(value, language);
  const at = (instant: string) => whenText(instant, now, view.shop.desk.timeZone, language);
  const ahead = (instant: string | null): instant is string =>
    instant !== null && Date.parse(instant) > now;
  const { opensAt, closesAt, perPlayerLimit, heldByMe, stockLeft } = reward;
  return (
    <>
      {gone ? null : (
        <Line icon="cube-outline" words={t("shop.left", { count: number(stockLeft) })} />
      )}
      {ahead(opensAt) ? (
        <Line icon="calendar-outline" words={`${t("rewards.opensAt")} ${at(opensAt)}`} />
      ) : null}
      {ahead(closesAt) ? (
        <Line icon="calendar-outline" words={`${t("rewards.closesAt")} ${at(closesAt)}`} />
      ) : null}
      {perPlayerLimit !== null && heldByMe > 0 ? (
        <Line
          icon="checkmark"
          words={t("market.held", { count: number(heldByMe), limit: number(perPlayerLimit) })}
        />
      ) : null}
    </>
  );
}

/** How a prize reaches the player: at the desk within its time, or as a code at once. */
function Handover({ prize: { reward, action }, view, now }: Shown) {
  const { t, language } = useI18n();
  if (reward.kind === "digital")
    return (
      <>
        <Line icon="flash-outline" words={t("souk.codeNow")} />
        <Line icon="lock-closed-outline" words={t("souk.final")} />
      </>
    );
  const time = leftText(view.shop.pickupMinutes * 60_000, language);
  return (
    <>
      {action === "at_desk" ? (
        <Line icon="storefront-outline" words={t("shop.atDesk")} info={t("shop.atDeskHint")} />
      ) : null}
      <DeskLines desk={view.shop.desk} now={now} />
      {time === null || !view.shop.reservation ? null : (
        <Line
          icon="hourglass-outline"
          words={t("souk.pickup", { time })}
          info={t("souk.pickupInfo")}
        />
      )}
    </>
  );
}

/**
 * What it costs, and what is left after it; for a prize further away, the way that is still to go. What cannot be had now has
 * its price alone, and what is gone has none, as on the shelf.
 */
function Cost({ prize: { reward, action, missing, gone }, view }: Omit<Shown, "now">) {
  const { t, language } = useI18n();
  const number = (value: number) => formatNumber(value, language);
  if (gone) return null;
  if (missing > 0) {
    const left = t("market.remaining", { count: number(missing) });
    return (
      <View style={s.way}>
        <View style={s.between}>
          <PriceTag price={reward.price} glows={false} />
          <AppText variant="label" style={s.left}>
            {left}
          </AppText>
        </View>
        <Meter value={reward.price - missing} goal={reward.price} label={left} />
      </View>
    );
  }
  if (action !== "redeem" && action !== "at_desk")
    return <PriceTag price={reward.price} glows={false} />;
  const sums = [
    ["market.before", view.balance],
    ["market.cost", reward.price],
    ["souk.after", view.balance - reward.price],
  ] as const;
  return (
    <View style={s.sums}>
      {sums.map(([label, amount], at) => (
        <View key={label} style={[s.sum, at > 0 && s.next]}>
          <AppText muted style={s.caption}>
            {t(label)}
          </AppText>
          <AppText variant="label" style={[s.amount, at === 2 && s.rest]}>
            {number(amount)}
          </AppText>
        </View>
      ))}
    </View>
  );
}

/** Whether the price touches the player's place in the ranking: said when it does, behind the info button when not. */
function RankNote({ lowers }: Readonly<{ lowers: boolean }>) {
  const { t } = useI18n();
  return lowers ? (
    <Line icon="trending-down-outline" words={t("shop.lowersRank")} />
  ) : (
    <Line icon="podium-outline" words={t("nav.ranking")} info={t("market.scoreSafe")} />
  );
}

/** A prize on the counter, with all there is to know before it is reserved (section 3.5). */
export function Offer({
  prize,
  view,
  now,
  back,
  onPin,
}: Shown &
  Readonly<{
    /** Its ticket has just gone back. */
    back: boolean;
    /** Makes it the goal, or no longer; undefined while a call runs. */
    onPin: ((reward: ShopReward | null) => void) | undefined;
  }>) {
  const { t, language } = useI18n();
  const sponsors = useSponsors();
  const { reward, gone } = prize;
  const shown = { prize, view, now };
  const hurdle = useHurdle(shown);
  const pinned = view.goalRewardId === reward.id;
  const name = textIn(reward.name, language);
  const text = textIn(reward.description, language);
  return (
    <View style={s.offer}>
      <Showcase
        prize={prize}
        pin={
          <RoundButton
            icon={pinned ? "flag" : "flag-outline"}
            label={t(pinned ? "market.unpin" : "market.pin", { name })}
            selected={pinned}
            disabled={onPin === undefined}
            onPress={() => onPin?.(pinned ? null : reward)}
          />
        }
      />
      {back ? (
        <View accessibilityRole="alert">
          <Tag tone="good" icon="checkmark" label={t("souk.cancelled")} />
        </View>
      ) : null}
      <View style={s.head}>
        <AppText variant="title" accessibilityRole="header" style={s.name}>
          {name}
        </AppText>
        {hurdle === null ? null : <Tag tone={gone ? "bad" : "calm"} label={hurdle} />}
        {text === "" ? null : <AppText muted>{text}</AppText>}
        <PresentedBy sponsor={sponsors.of("reward", reward.id)} />
      </View>
      <Cost prize={prize} view={view} />
      <View style={s.facts}>
        <Handover {...shown} />
        <Window {...shown} />
        {gone ? null : <RankNote lowers={view.shop.spendLowersRank} />}
      </View>
      <ReportButton subject={{ kind: "reward", targetId: reward.id }} />
    </View>
  );
}

/** The terms before a first reservation (FR-515): the organizer's own, or the three that hold everywhere. */
export function Terms({ prize: { reward }, view }: Pick<Shown, "prize" | "view">) {
  const { t, language } = useI18n();
  const own = view.shop.rules === null ? "" : textIn(view.shop.rules, language);
  const time = spanText(view.shop.pickupMinutes * 60_000, language);
  const digital = reward.kind === "digital";
  return (
    <View style={s.offer}>
      <AppText variant="title" accessibilityRole="header" style={s.name}>
        {t("shop.rulesTitle")}
      </AppText>
      {own === "" ? (
        <View style={s.rules}>
          <Line icon="wallet-outline" words={t("souk.rulePay")} />
          {digital ? <Line icon="flash-outline" words={t("souk.codeNow")} /> : null}
          {digital || time === null ? null : (
            <Line icon="hourglass-outline" words={t("souk.ruleTime", { time })} />
          )}
          <Line
            icon={digital ? "lock-closed-outline" : "arrow-undo-outline"}
            words={t(digital ? "souk.final" : "souk.ruleCancel")}
          />
        </View>
      ) : (
        <AppText>{own}</AppText>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  offer: { gap: 14 },
  tags: { position: "absolute", top: 10, start: 10, end: 64, flexDirection: "row", gap: 6 },
  pin: { position: "absolute", top: 8, end: 8 },
  head: { gap: 8 },
  name: { fontSize: 24, lineHeight: 34 },
  facts: { gap: 6 },
  rules: { gap: 14 },
  way: { gap: 10 },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  left: { fontSize: 15, lineHeight: 22, color: c.brassInk },
  sums: {
    flexDirection: "row",
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: c.rule,
    backgroundColor: c.page,
  },
  sum: { flex: 1, alignItems: "center", gap: 1, paddingHorizontal: 5 },
  next: { borderStartWidth: 1, borderColor: c.rule },
  caption: { fontSize: 13, lineHeight: 19, textAlign: "center" },
  amount: { fontSize: 21, lineHeight: 29, fontVariant: ["tabular-nums"] },
  rest: { color: c.pine },
});
