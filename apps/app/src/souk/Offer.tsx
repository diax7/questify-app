import { EXPEDITION as c, formatNumber, type MessageKey } from "@questify/shared";
import type { ReactNode } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { leftText, spanText } from "#src/event/countdown.ts";
import { PresentedBy } from "#src/event/PresentedBy.tsx";
import type { RewardAction, ShopReward, ShopView } from "#src/event/shop-api.ts";
import { ToGo } from "#src/event/ToGo.tsx";
import { unlockLine } from "#src/event/unlock.ts";
import { useSponsors } from "#src/event/useSponsors.ts";
import { whenText } from "#src/event/when.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { ReportButton } from "#src/questify/ReportButton.tsx";
import { Framed } from "#src/souk/Framed.tsx";
import { GoalFlag } from "#src/souk/GoalFlag.tsx";
import { DeskLines, Line } from "#src/souk/Line.tsx";
import { PriceTag } from "#src/souk/PriceTag.tsx";
import { hasFlag, type Prize } from "#src/souk/shelves.ts";

type Shown = Readonly<{ prize: Prize; view: ShopView; now: number }>;

/** How large the picture of a prize is on the sheet: as wide as a phone, and beside its words on a `wide` page. */
export function useShowcase(): Readonly<{ wide: boolean; width: number; height: number }> {
  const { width, height } = useWindowDimensions();
  if (width >= 560) return { wide: true, width: 264, height: 198 };
  return { wide: false, width: width - 36, height: height < 720 ? 132 : 196 };
}

const TAGS = ["limited", "popular", "new"] as const;

/** The prize in its frame with its marks on it. The flag hangs on the lower edge, so it hides next to nothing of the prize. */
function Showcase({ prize, flag }: Readonly<{ prize: Prize; flag: ReactNode }>) {
  const { t } = useI18n();
  const { wide, width, height } = useShowcase();
  const { reward } = prize;
  return (
    <View style={!wide && s.stage}>
      <Framed prize={prize} width={width} height={height}>
        <View style={s.tags}>
          {TAGS.filter((tag) => reward.tags[tag]).map((tag) => (
            <Tag key={tag} raised tone="hot" label={t(`rewards.tag.${tag}`)} />
          ))}
        </View>
      </Framed>
      <View style={s.flag}>{flag}</View>
    </View>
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
  if (missing > 0)
    return (
      <ToGo price={reward.price} missing={missing}>
        <PriceTag price={reward.price} glows={false} />
      </ToGo>
    );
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

/** What the prize is, under its picture, or beside it on a wide page, where the flag stands with the words. */
function About({
  prize: { reward, gone },
  hurdle,
  back,
  flag,
}: Pick<Shown, "prize"> & Readonly<{ hurdle: string | null; back: boolean; flag: ReactNode }>) {
  const { t, language } = useI18n();
  const sponsors = useSponsors();
  const text = textIn(reward.description, language);
  return (
    <>
      {back ? (
        <View accessibilityRole="alert">
          <Tag tone="good" icon="checkmark" label={t("souk.cancelled")} />
        </View>
      ) : null}
      <AppText variant="title" accessibilityRole="header" style={s.name}>
        {textIn(reward.name, language)}
      </AppText>
      {hurdle === null ? null : <Tag tone={gone ? "bad" : "calm"} label={hurdle} />}
      {text === "" ? null : (
        <AppText own muted>
          {text}
        </AppText>
      )}
      <PresentedBy sponsor={sponsors.of("reward", reward.id)} />
      {flag}
    </>
  );
}

/** A prize on the counter, with all there is to know before it is reserved (section 3.5). */
export function Offer({
  prize,
  view,
  now,
  ended,
  back,
  onPin,
}: Shown &
  Readonly<{
    /** The event is over: nothing more can be earned. */
    ended: boolean;
    /** Its ticket has just gone back. */
    back: boolean;
    /** Makes it the goal, or no longer; undefined while a call runs. */
    onPin: ((reward: ShopReward | null) => void) | undefined;
  }>) {
  const { wide } = useShowcase();
  const { reward, gone } = prize;
  const shown = { prize, view, now };
  const hurdle = useHurdle(shown);
  const pinned = view.goalRewardId === reward.id;
  const press = onPin && (() => onPin(pinned ? null : reward));
  const flag = hasFlag(prize, { pinned, ended }) && <GoalFlag pinned={pinned} onPress={press} />;
  const about = { prize, hurdle, back };
  return (
    <View style={s.offer}>
      <View style={wide && s.beside}>
        <Showcase prize={prize} flag={wide ? null : flag} />
        <View style={[s.head, wide && s.fill]}>
          <About {...about} flag={wide ? <View style={s.pin}>{flag}</View> : null} />
        </View>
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
  tags: {
    position: "absolute",
    top: 10,
    start: 10,
    end: 10,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  // Half of the flag is on the picture. The other half has its room also while there is no flag, so nothing jumps.
  stage: { paddingBottom: 22 },
  flag: { position: "absolute", bottom: 0, end: 12 },
  // On a wide page the words begin beside the picture, not under it.
  beside: { flexDirection: "row", gap: 18 },
  fill: { flex: 1, paddingTop: 4 },
  head: { gap: 8 },
  pin: { flexDirection: "row", paddingTop: 4 },
  name: { fontSize: 24, lineHeight: 34 },
  facts: { gap: 6 },
  rules: { gap: 14 },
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
