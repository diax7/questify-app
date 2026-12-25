import type { CardLayout } from "@questify/shared";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useWindowDimensions } from "react-native";
import { usePull } from "#src/api/use-fresh.ts";
import { RoundButton } from "#src/components/RoundButton.tsx";
import { useEvent } from "#src/event/EventContext.tsx";
import { EventScreen } from "#src/event/EventScreen.tsx";
import type { ShopReward, ShopView } from "#src/event/shop-api.ts";
import { PAGE } from "#src/event/stage.ts";
import type { ShopActions, Step } from "#src/event/use-shop.ts";
import { useSponsors } from "#src/event/useSponsors.ts";
import { openWay } from "#src/event/ways.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { Board } from "#src/souk/Board.tsx";
import type { Size } from "#src/souk/entrance.ts";
import { Lane, useLaneWay } from "#src/souk/Lane.tsx";
import { laneOf, type LanePlan } from "#src/souk/lane-plan.ts";
import { LaneHead } from "#src/souk/LaneHead.tsx";
import { Past } from "#src/souk/Past.tsx";
import { Pill } from "#src/souk/Pill.tsx";
import { ALL, ShelfFilter } from "#src/souk/ShelfFilter.tsx";
import { acrossOf, boardsOf, type Prize, type Shelf } from "#src/souk/shelves.ts";
import { SoukSheet } from "#src/souk/SoukSheet.tsx";
import { StallSign } from "#src/souk/StallSign.tsx";
import { useLook } from "#src/souk/use-look.ts";
import { useTears, type Tears } from "#src/souk/use-tears.ts";
import { Night } from "#src/trail/TrailPage.tsx";

type Row =
  | Readonly<{ kind: "name"; key: string; section: string }>
  | Readonly<{ kind: "board"; key: string; prizes: readonly Prize[]; turn: number }>;

/** How many prizes of a shelf stand beside each other on its boards. */
function useAcross(room: number): (shelf: Shelf, look: CardLayout) => number {
  const { language } = useI18n();
  const { fontScale } = useWindowDimensions();
  return useCallback(
    ({ prizes }, look) => {
      const names = prizes.map(({ reward }) => textIn(reward.name, language));
      return acrossOf({ names, room, words: fontScale, look });
    },
    [room, language, fontScale],
  );
}

/** The rows of the lane: the name of each shelf that has one, and its boards. */
function useRows(shelves: readonly Shelf[], room: number, look: CardLayout): readonly Row[] {
  const across = useAcross(room);
  return useMemo(() => {
    let turn = 0;
    return shelves.flatMap((shelf) => {
      const { section, prizes } = shelf;
      const boards = boardsOf(prizes, across(shelf, look)).map((board) => ({
        kind: "board" as const,
        key: board.map(({ reward }) => reward.id).join("+"),
        prizes: board,
        turn: turn++,
      }));
      return section === null
        ? boards
        : [{ kind: "name" as const, key: `shelf:${section}`, section }, ...boards];
    });
  }, [shelves, look, across]);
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

/** Where the player's points came from and went. Its word gives way where the title of the page would break. */
function HistoryButton({ crowded }: Readonly<{ crowded: boolean }>) {
  const { t } = useI18n();
  const { eventId } = useEvent();
  const { width, fontScale } = useWindowDimensions();
  const history = {
    icon: "receipt-outline",
    label: t("history.title"),
    onPress: () => openWay("history", eventId),
  } as const;
  const tight = width / fontScale < (crowded ? 360 : 300);
  return tight ? <RoundButton {...history} /> : <Pill size={16} {...history} />;
}

/** The tools of the shop beside its title. Another look is offered only where prizes can stand beside each other. */
function Tools({
  shelves,
  ...looks
}: Parameters<typeof LookButton>[0] & Readonly<{ shelves: readonly Shelf[] }>) {
  const { width } = useWindowDimensions();
  const across = useAcross(Math.min(width, WIDEST_TAB) - PAGE * 2);
  const pairs = shelves.some((shelf) => across(shelf, "grid") > 1);
  return (
    <>
      {pairs ? <LookButton {...looks} /> : null}
      <HistoryButton crowded={pairs} />
    </>
  );
}

/** The Rewards tab with an event's shop: the market lane, its shelves, and the sheet that opens over it. */
export function SoukPage({ view: listed, ...page }: Shown) {
  const { t } = useI18n();
  const { eventId, layout } = useEvent();
  const { now, ended, actions } = page;
  const [look, setLook] = useLook(layout.looks.shop);
  const ticket = actions.step?.stage === "ticket" ? actions.step.id : undefined;
  const tears = useTears(eventId, listed, ticket);
  const { view, torn } = tears;
  const shown = { ...page, view };
  const plan = useMemo(() => laneOf(view, { now, ended, torn }), [view, now, ended, torn]);
  const { stands, sections, only, choose } = useShelves(plan.shelves, namedBy(actions.step));
  return (
    <>
      <EventScreen
        flush
        title={t("nav.rewards")}
        action={<Tools shelves={stands} look={look} onChange={setLook} />}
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
          <StallSign section={row.section} width={size.width} />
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
      foot={
        <Past
          past={plan.past}
          view={view}
          now={now}
          width={room}
          onOpen={({ id }) => open({ stage: "ticket", id })}
        />
      }
    />
  );
}

/** How wide a tab becomes on a wide page (`EventScreen`). */
const WIDEST_TAB = 820;
