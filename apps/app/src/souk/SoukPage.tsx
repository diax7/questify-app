import { EXPEDITION as c, formatNumber, type CardLayout } from "@questify/shared";
import { useCallback, useEffect, useMemo, useState } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { usePull } from "#src/api/use-fresh.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Button } from "#src/components/Controls.tsx";
import { RoundButton } from "#src/components/RoundButton.tsx";
import { useEvent } from "#src/event/EventContext.tsx";
import { EventScreen } from "#src/event/EventScreen.tsx";
import type { MyRedemption, ShopReward, ShopView } from "#src/event/shop-api.ts";
import { PAGE } from "#src/event/stage.ts";
import type { ShopActions, Step } from "#src/event/use-shop.ts";
import { useSponsors } from "#src/event/useSponsors.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { Fold } from "#src/motion/Fold.tsx";
import { Board } from "#src/souk/Board.tsx";
import { Lane, useLaneWay, type Size } from "#src/souk/Lane.tsx";
import { laneOf, type LanePlan } from "#src/souk/lane-plan.ts";
import { LaneHead } from "#src/souk/LaneHead.tsx";
import { LaneTicket } from "#src/souk/LaneTicket.tsx";
import { ALL, ShelfFilter, useShelfName } from "#src/souk/ShelfFilter.tsx";
import { acrossOf, boardsOf, type Prize, type Shelf } from "#src/souk/shelves.ts";
import { SoukSheet } from "#src/souk/SoukSheet.tsx";
import { useLook } from "#src/souk/use-look.ts";
import { useTears, type Tears } from "#src/souk/use-tears.ts";
import { Night } from "#src/trail/TrailPage.tsx";

type Row =
  | Readonly<{ kind: "name"; key: string; section: string }>
  | Readonly<{ kind: "board"; key: string; prizes: readonly Prize[]; turn: number }>;

/** The rows of the lane: the name of each shelf that has one, and its boards. */
function useRows(shelves: readonly Shelf[], room: number, look: CardLayout): readonly Row[] {
  const { language } = useI18n();
  const { fontScale } = useWindowDimensions();
  return useMemo(() => {
    let turn = 0;
    return shelves.flatMap(({ section, prizes }) => {
      const names = prizes.map(({ reward }) => textIn(reward.name, language));
      const across = acrossOf({ names, room, words: fontScale, look });
      const boards = boardsOf(prizes, across).map((board) => ({
        kind: "board" as const,
        key: board.map(({ reward }) => reward.id).join("+"),
        prizes: board,
        turn: turn++,
      }));
      return section === null
        ? boards
        : [{ kind: "name" as const, key: `shelf:${section}`, section }, ...boards];
    });
  }, [shelves, room, look, language, fontScale]);
}

type Shown = Readonly<{
  view: ShopView;
  now: number;
  /** The event is over. */
  ended: boolean;
  again: () => Promise<void>;
  actions: ShopActions;
}>;

/** The prize an address has named, for as long as its sheet lies open. */
const namedBy = (step: Step | undefined): string | undefined =>
  step?.stage === "offer" && step.named === true ? step.reward.id : undefined;

/** The row with the board of this prize; below 0 when it stands at the head of the lane, as the goal or on a ticket. */
const rowOf = (rows: readonly Row[], prize: string | undefined): number | undefined =>
  prize === undefined
    ? undefined
    : rows.findIndex(
        (row) => row.kind === "board" && row.prizes.some(({ reward }) => reward.id === prize),
      );

/** Which of the shelves the player looks at. For a prize that was `named` all of them are there. */
function useShelves(shelves: readonly Shelf[], named: string | undefined) {
  const [chosen, choose] = useState<string>(ALL);
  useEffect(() => {
    if (named !== undefined) choose(ALL);
  }, [named]);
  const sections = shelves.flatMap(({ section }) => (section === null ? [] : [section]));
  const only = sections.includes(chosen) ? chosen : ALL;
  const stands = useMemo(
    () => (only === ALL ? shelves : shelves.filter(({ section }) => section === only)),
    [shelves, only],
  );
  return { stands, sections, only, choose };
}

/** Pictures beside each other, or one prize with its words on each board. */
function LookButton({
  look,
  onChange,
}: Readonly<{ look: CardLayout; onChange: (look: CardLayout) => void }>) {
  const { t } = useI18n();
  const grid = look === "grid";
  return (
    <RoundButton
      icon={grid ? "list" : "grid-outline"}
      label={t(grid ? "market.list" : "market.grid")}
      onPress={() => onChange(grid ? "list" : "grid")}
    />
  );
}

/** The Rewards tab with an event's shop: the market lane, its shelves, and the sheet that opens over it. */
export function SoukPage({ view: listed, ...page }: Shown) {
  const { t } = useI18n();
  const { eventId, layout } = useEvent();
  const { now, ended, actions } = page;
  const [look, setLook] = useLook(layout.looks.shop);
  const ticket = actions.step?.stage === "ticket" ? actions.step.id : undefined;
  const tears = useTears(eventId, listed, ticket === undefined ? 0 : 1);
  const { view, torn } = tears;
  const shown = { ...page, view };
  const plan = useMemo(() => laneOf(view, { now, ended, torn }), [view, now, ended, torn]);
  const { stands, sections, only, choose } = useShelves(plan.shelves, namedBy(actions.step));
  return (
    <>
      <EventScreen
        flush
        title={t("nav.rewards")}
        action={stands.length === 0 ? undefined : <LookButton look={look} onChange={setLook} />}
      >
        <Night count={<ShelfFilter sections={sections} chosen={only} onChoose={choose} />}>
          {(size) => (
            <Stalls {...shown} size={size} plan={plan} shelves={stands} look={look} tears={tears} />
          )}
        </Night>
      </EventScreen>
      <SoukSheet {...shown} tear={ticket === undefined ? "torn" : tears.tearOf(ticket)} />
    </>
  );
}

/** The lane with everything on it. */
function Stalls({
  size,
  plan,
  shelves,
  look,
  tears,
  ...shown
}: Shown &
  Readonly<{
    size: Size;
    plan: LanePlan;
    /** Those of the plan's shelves the player looks at. */
    shelves: readonly Shelf[];
    look: CardLayout;
    tears: Tears;
  }>) {
  const nameOf = useShelfName();
  const sponsors = useSponsors();
  const { view, now, again, actions } = shown;
  const pull = usePull(again);
  const room = size.width - PAGE * 2;
  const rows = useRows(shelves, room, look);
  const { toTop, ...way } = useLaneWay<Row>(rowOf(rows, namedBy(actions.step)));
  const { open, returned } = actions;
  const inspect = useCallback((reward: ShopReward) => open({ stage: "offer", reward }), [open]);
  const sponsorOf = useCallback((id: string) => sponsors.of("reward", id), [sponsors]);
  // What has just come stands at the top of the lane: a word about a reservation, or a ticket.
  const tickets = view.redemptions.length;
  useEffect(() => toTop(), [toTop, returned, tickets]);
  return (
    <Lane
      size={size}
      rows={rows}
      way={way}
      pull={pull}
      renderRow={(row) =>
        row.kind === "name" ? (
          <AppText variant="title" accessibilityRole="header" style={s.name}>
            {nameOf(row.section)}
          </AppText>
        ) : (
          <Board
            prizes={row.prizes}
            turn={row.turn}
            room={room}
            width={size.width}
            now={now}
            zone={view.shop.desk.timeZone}
            sponsorOf={sponsorOf}
            onOpen={inspect}
          />
        )
      }
      head={<LaneHead {...shown} plan={plan} width={room} tears={tears} />}
      foot={<Past {...shown} past={plan.past} />}
    />
  );
}

/** The used tickets, at the end of the lane. */
function Past({ past, view, now, actions }: Shown & Readonly<{ past: readonly MyRedemption[] }>) {
  const { t, language } = useI18n();
  const [open, setOpen] = useState(false);
  if (past.length === 0) return <View style={s.end} />;
  const count = formatNumber(past.length, language);
  return (
    <View style={s.past}>
      <Button
        kind="text"
        label={t(open ? "market.hideHistory" : "market.history", { count })}
        onPress={() => setOpen(!open)}
      />
      <Fold open={open}>
        <View style={s.used}>
          {past.map((mine) => (
            <LaneTicket
              key={mine.id}
              mine={mine}
              view={view}
              now={now}
              tear="torn"
              onPress={() => actions.open({ stage: "ticket", id: mine.id })}
            />
          ))}
        </View>
      </Fold>
    </View>
  );
}

const s = StyleSheet.create({
  name: {
    fontSize: 21,
    lineHeight: 32,
    color: c.cream,
    paddingHorizontal: PAGE,
    paddingTop: 6,
    paddingBottom: 10,
  },
  end: { height: 30 },
  past: { paddingHorizontal: PAGE, paddingTop: 6, paddingBottom: 30 },
  used: { gap: 12, paddingVertical: 10 },
});
