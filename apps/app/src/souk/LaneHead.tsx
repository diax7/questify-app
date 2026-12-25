import type { ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { Problem } from "#src/components/Controls.tsx";
import { StateView } from "#src/components/StateView.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { useEvent } from "#src/event/EventContext.tsx";
import { GoalCard } from "#src/event/GoalCard.tsx";
import { isLive } from "#src/event/market.ts";
import { pickupNeedsCheck } from "#src/event/PickupPassClock.ts";
import type { MyRedemption, ShopView } from "#src/event/shop-api.ts";
import { PAGE } from "#src/event/stage.ts";
import type { ShopActions } from "#src/event/use-shop.ts";
import { useSponsors } from "#src/event/useSponsors.ts";
import { openWay } from "#src/event/ways.ts";
import { startText, whenText } from "#src/event/when.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { Enter } from "#src/motion/Enter.tsx";
import type { LanePlan } from "#src/souk/lane-plan.ts";
import { LaneTicket } from "#src/souk/LaneTicket.tsx";
import { drawingOf } from "#src/souk/pictured.ts";
import { PriceTag } from "#src/souk/PriceTag.tsx";
import type { Prize } from "#src/souk/shelves.ts";
import type { Tear } from "#src/souk/tear.ts";
import { usePrizeWords } from "#src/souk/use-prize-words.ts";
import type { Tears } from "#src/souk/use-tears.ts";

type Standing = Readonly<{ view: ShopView; now: number; ended: boolean }>;

/** A day never parts from its month at the end of a line. */
const dayWithMonth = (date: string): string => date.replace(/(\d) (?=\p{L})/u, "$1\u00a0");

/** What the shop itself has to say: that it opens later, that it is closed, that it is empty, or how long it stays. */
function ShopSign({ view, now, ended }: Standing) {
  const { t, language } = useI18n();
  const { eventId } = useEvent();
  const { state, closesAt, desk } = view.shop;
  if (state === "closed")
    return (
      <StateView
        size="section"
        pose="sleep"
        title={
          closesAt === null
            ? t("shop.closed")
            : t("shopWindow.closedOn", {
                date: dayWithMonth(startText(closesAt, desk.timeZone, language)),
              })
        }
        action={{ label: t("history.title"), onPress: () => openWay("history", eventId) }}
      />
    );
  if (view.rewards.length === 0)
    return <StateView size="section" pose="chest" title={t("shop.empty")} />;
  if (state === "not_open")
    return <StateView size="section" pose="wait" title={t("shop.notOpen")} />;
  if (!ended || closesAt === null) return null;
  const time = whenText(closesAt, now, desk.timeZone, language);
  return <Tag raised icon="hourglass-outline" label={t("town.openUntil", { time })} />;
}

/** The player's tickets on the sand: one alone, or several in a row that slides to the side. */
function Tickets({
  tickets,
  width,
  draw,
}: Readonly<{
  tickets: readonly MyRedemption[];
  /** The room for one ticket alone. */
  width: number;
  draw: (mine: MyRedemption) => ReactNode;
}>) {
  if (tickets.length < 2) return tickets.map((mine) => <Enter key={mine.id}>{draw(mine)}</Enter>);
  const each = width - (width < 320 ? PEEK.small : PEEK.usual);
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      snapToInterval={each + GAP}
      decelerationRate="fast"
      style={s.slides}
      contentContainerStyle={s.row}
    >
      {tickets.map((mine, at) => (
        <Enter key={mine.id} index={at} style={{ width: each }}>
          {draw(mine)}
        </Enter>
      ))}
    </ScrollView>
  );
}

/** What the shelf would say of the goal: its price unless the button does, how many are left, and what stands in the way. */
function GoalFacts({ prize, view, now }: Readonly<{ prize: Prize; view: ShopView; now: number }>) {
  const { state, stock } = usePrizeWords(prize, { now, zone: view.shop.desk.timeZone });
  const { reward, action, gone, glows } = prize;
  // That it is gone, or waits for a goal of everybody, is the card's own to say.
  if (gone) return null;
  const way = action === "community_locked" ? null : state;
  return (
    <>
      <View style={s.facts}>
        {action === "redeem" ? null : <PriceTag price={reward.price} glows={glows} />}
        <AppText muted style={s.stock}>
          {stock}
        </AppText>
      </View>
      {way === null ? null : <Tag {...way} />}
    </>
  );
}

/** What waits for the player before the shelves begin: their tickets, what the shop has to say, and the prize they save for. */
export function LaneHead({
  plan: { tickets, goal },
  width,
  tears,
  again,
  actions,
  ...standing
}: Standing &
  Readonly<{
    plan: Pick<LanePlan, "tickets" | "goal">;
    /** The room between the sides of the page. */
    width: number;
    tears: Pick<Tears, "tearOf">;
    again: () => Promise<void>;
    actions: ShopActions;
  }>) {
  const { t } = useI18n();
  const { eventId } = useEvent();
  const sponsors = useSponsors();
  const { view, now } = standing;
  const { step, open, problem, returned } = actions;
  const press = (mine: MyRedemption) => {
    if (mine.status === "reserved" && pickupNeedsCheck(mine, now)) void again();
    else open({ stage: "ticket", id: mine.id });
  };
  const tearOf = ({ id, status }: MyRedemption): Tear => {
    if (isLive({ status })) return "whole";
    // The sheet over the lane shows how this one is torn.
    return step?.stage === "ticket" && step.id === id ? "torn" : tears.tearOf(id);
  };
  return (
    <View style={s.head}>
      {step === undefined ? <Problem problem={problem} /> : null}
      {returned ? (
        <View accessibilityRole="alert">
          <Tag raised tone="good" icon="checkmark" label={t("souk.cancelled")} />
        </View>
      ) : null}
      <Tickets
        tickets={tickets}
        width={width}
        draw={(mine) => (
          <LaneTicket
            mine={mine}
            view={view}
            now={now}
            tear={tearOf(mine)}
            stays
            onPress={() => press(mine)}
          />
        )}
      />
      <ShopSign {...standing} />
      {goal === null ? null : (
        <Enter index={tickets.length + 1}>
          <GoalCard
            eventId={eventId}
            goal={goal.goal}
            zone={view.shop.desk.timeZone}
            art={drawingOf(goal.prize.reward)}
            facts={<GoalFacts prize={goal.prize} view={view} now={now} />}
            shut={goal.prize.action !== "redeem"}
            sponsor={sponsors.of("reward", goal.prize.reward.id)}
            onPress={() => open({ stage: "offer", reward: goal.prize.reward })}
          />
        </Enter>
      )}
    </View>
  );
}

const GAP = 12;
/** How much shorter than the lane a ticket is when there are several, so the next one can be seen. */
const PEEK = { small: 20, usual: 34 } as const;
/** The row reaches out above and below, so the shade of a ticket is not cut off. */
const SHADE = 22;
const s = StyleSheet.create({
  head: { gap: 14, paddingHorizontal: PAGE, paddingBottom: 18 },
  slides: { marginHorizontal: -PAGE, marginVertical: -SHADE },
  row: { gap: GAP, paddingHorizontal: PAGE, paddingVertical: SHADE },
  facts: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 },
  stock: { flexShrink: 1, fontSize: 14, lineHeight: 20 },
});
