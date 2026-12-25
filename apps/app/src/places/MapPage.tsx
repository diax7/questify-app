import {
  toLocalInput,
  type MemberMap,
  type MemberMaps,
  type MemberSession,
} from "@questify/shared";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import type { Pull } from "#src/api/use-fresh.ts";
import { Painted } from "#src/art/Painted.tsx";
import { Choices } from "#src/components/Choices.tsx";
import { Loaded } from "#src/components/Loaded.tsx";
import { PageBody } from "#src/components/PageBody.tsx";
import { pullControl } from "#src/components/pull-control.tsx";
import { RoundButton } from "#src/components/RoundButton.tsx";
import { Sheet } from "#src/components/Sheet.tsx";
import { StateView } from "#src/components/StateView.tsx";
import { useEvent } from "#src/event/EventContext.tsx";
import { EventPage, EventScreen } from "#src/event/EventScreen.tsx";
import { isHere, mapToShow } from "#src/event/maps.ts";
import { Fact } from "#src/event/QuestFacts.tsx";
import type { Quest } from "#src/event/quests-api.ts";
import { useClock } from "#src/event/use-clock.ts";
import { useZone } from "#src/event/use-zone.ts";
import { openWay } from "#src/event/ways.ts";
import { whenText } from "#src/event/when.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { Enter } from "#src/motion/Enter.tsx";
import { Bone, Loading } from "#src/motion/Skeleton.tsx";
import { windowOf } from "#src/places/board.ts";
import { CLOSEST, type Size } from "#src/places/lens.ts";
import { MapBoard, useBoard, type BoardProps } from "#src/places/MapBoard.tsx";
import { NextStop } from "#src/places/NextStop.tsx";
import { MARGIN } from "#src/places/Paper.tsx";
import { PlaceCards, namedSpot, type AtOf } from "#src/places/PlaceCards.tsx";
import { SpotCard } from "#src/places/SpotCard.tsx";
import { SpotList, SpotRows } from "#src/places/SpotList.tsx";
import {
  firstChoice,
  namedPlaces,
  mapWith,
  pinned,
  questsAt,
  sessionsAt,
  spotsOf,
  type Spot,
  type Told,
  whereIs,
} from "#src/places/spots.ts";
import { useEventMap } from "#src/places/use-event-map.ts";
import { useWall } from "#src/souk/Lane.tsx";
import { Ground } from "#src/trail/Ground.tsx";
import { Night } from "#src/trail/TrailPage.tsx";

/** What a link asked for: a map, a pin on it, or both. */
export type Asked = Readonly<{ map?: string | undefined; pin?: string | undefined }>;

/** The map and the pin that are chosen. Each link that arrives chooses anew: the tab stays there under the other pages. */
function useChosen(asked: Asked) {
  const [chosen, setChosen] = useState<Asked>(asked);
  const { map, pin } = asked;
  useEffect(() => {
    if (map === undefined && pin === undefined) return;
    setChosen({ map, pin });
    // Taken in: the same place can be asked for again, after another pin was chosen here.
    router.setParams({ map: undefined, pin: undefined });
  }, [map, pin]);
  return { chosen, setChosen };
}

/**
 * The map that is shown: the chosen one, the one that holds the chosen pin, the one the player is on, the one with the next
 * stop when it has a picture, or the first.
 */
function shownMap(
  data: MemberMaps,
  { map, pin }: Asked,
  next: Quest | null,
): MemberMap | undefined {
  const picked = data.maps.find(({ pins }) => pins.some(({ id }) => id === pin))?.id;
  const ahead = data.here !== null || next === null ? undefined : mapWith(data, next);
  return mapToShow(data, map ?? picked ?? (ahead?.image ? ahead.id : undefined));
}

/** From this width on the list stands beside the map. */
const BESIDE = 700;
/** The table around the paper. */
const TABLE = 12;

type Shown = Readonly<{
  eventId: string;
  size: Size;
  data: MemberMaps;
  map: MemberMap;
  spots: readonly Spot[];
  next: Quest | null;
  atOf: AtOf;
  picked: string | undefined;
  onPick: (pin: string) => void;
  pull: Pull;
}>;

/** Up to this width the table is the one painted for phones. */
const PHONE = 600;

/** How high the painted table is. A phone and a wide window each have their own, with the things on it where they are seen. */
const tableOf = (width: number) =>
  width < PHONE
    ? ({ name: "map-table-tall", high: width / 1.08, wide: width } as const)
    : ({
        name: "map-table",
        high: Math.max(420, width / 1.6),
        wide: Math.max(672, width),
      } as const);

/** How much of the table is seen over the paper: the compass and the cup look out from under it. */
const overPaper = (width: number): number => Math.round(width < PHONE ? width * 0.125 : 72);

/** The table by lantern light, and the dark wood it goes over into under a long list. */
function Table({ width, height, near }: Readonly<{ width: number; height: number; near: number }>) {
  const { name, high, wide } = tableOf(width);
  return (
    <View pointerEvents="none" style={[s.table, { height }]}>
      <View style={[s.wall, { top: high - 1 }]}>
        <Ground width={width} height={Math.max(1, height - high + 1)} near={near} art="souk-wall" />
      </View>
      <View style={[s.top, { height: high }]}>
        <Painted
          name={name}
          style={{ width: wide, height: high, marginStart: (width - wide) / 2 }}
        />
      </View>
    </View>
  );
}

/** What stands on the table under the paper: the next stop, two ways to look closer, and when the player was last scanned. */
function UnderMap({
  data,
  map,
  next,
  eventId,
  board: { look, print },
}: Pick<Shown, "data" | "map" | "next" | "eventId"> &
  Readonly<{ board: ReturnType<typeof useBoard> }>) {
  const { t, language } = useI18n();
  const zone = useZone();
  const now = useClock();
  const { zoom } = look.lens;
  const here = map.pins.some((pin) => isHere(data, pin)) ? data.here : null;
  const scan =
    here === null ? null : (
      <Fact
        icon="navigate-outline"
        words={t("places.lastScan", { time: whenText(here.at, now, zone, language) })}
        whole
      />
    );
  const buttons = (
    <View style={s.under}>
      <View style={s.fact}>
        {next === null ? (
          scan
        ) : (
          <NextStop quest={next} place={whereIs(next, data, language)} eventId={eventId} />
        )}
      </View>
      <RoundButton
        icon="remove"
        label={t("places.wider")}
        disabled={print.lost || zoom <= 1}
        onPress={look.wider}
      />
      <RoundButton
        icon="add"
        label={t("places.closer")}
        disabled={print.lost || zoom >= CLOSEST}
        onPress={look.closer}
      />
    </View>
  );
  return next === null || scan === null ? (
    buttons
  ) : (
    <>
      {buttons}
      <View style={s.scan}>{scan}</View>
    </>
  );
}

/** Several pins on one spot, by name. */
function SameSpot({
  spots,
  onClose,
  onChoose,
}: Readonly<{
  spots: readonly Spot[] | null;
  onClose: () => void;
  onChoose: (spot: Spot) => void;
}>) {
  const { t } = useI18n();
  return (
    <Sheet
      visible={spots !== null}
      title={t("places.sameSpot", { count: spots?.length ?? 0 })}
      onClose={onClose}
    >
      <SpotRows spots={spots ?? []} chosen={undefined} onChoose={onChoose} />
    </Sheet>
  );
}

/** How big the window on the paper is: as wide as its side of the table, and never more than half of the screen high. */
function useWindow({ size, map }: Pick<Shown, "size" | "map">) {
  const { height } = useWindowDimensions();
  const beside = size.width >= BESIDE;
  const wide = beside ? size.width * 0.6 : size.width;
  const most = Math.min(height * 0.56, size.height - overPaper(size.width) - 76);
  const picture = map.image ?? undefined;
  const room = wide - (TABLE + MARGIN) * 2;
  const window = useMemo(() => windowOf(picture, room, most), [picture, room, most]);
  return { beside, wide, window };
}

/** A map with the organizer's picture: the paper on the table, the card of what is chosen, and everything by name. */
function PaperMap(shown: Shown) {
  const { eventId, size, data, map, spots, next, atOf, picked, onPick } = shown;
  const { beside, wide, window } = useWindow(shown);
  const page = useRef<ScrollView>(null);
  const [held, setHeld] = useState(false);
  const [same, setSame] = useState<readonly Spot[] | null>(null);
  const { near, height, watches } = useWall(size.width);
  const chosen = spots.find(({ id }) => id === picked) ?? firstChoice(spots);
  const pins = useMemo(() => pinned(spots), [spots]);
  const board = useBoard({ map, spots: pins, chosen: chosen?.id, size: window });
  const { print } = board;
  const pull: Pull = {
    ...shown.pull,
    pull: () => {
      if (print.lost) print.again();
      shown.pull.pull();
    },
  };
  const choose = useCallback((spot: Spot) => onPick(spot.id), [onPick]);
  const fromList = (spot: Spot) => {
    setSame(null);
    choose(spot);
    page.current?.scrollTo({ y: 0 });
  };
  const paper: BoardProps = {
    eventId,
    map,
    spots: pins,
    chosen: chosen?.id,
    onChoose: choose,
    onSame: setSame,
    size: window,
    onHold: setHeld,
  };
  const paperOnTable = (
    <View style={[s.paper, { paddingTop: overPaper(size.width) }, beside && { width: wide }]}>
      <MapBoard {...paper} {...board} />
      <UnderMap {...{ data, map, next, eventId, board }} />
    </View>
  );
  const words = (
    <View style={s.words}>
      {chosen === undefined ? null : (
        <Enter key={chosen.id} rise={8}>
          <SpotCard spot={chosen} at={atOf(chosen.name)} eventId={eventId} />
        </Enter>
      )}
      <SpotList spots={spots} chosen={chosen?.id} onChoose={fromList} />
    </View>
  );
  const table = <Table width={size.width} height={Math.max(size.height, height)} near={near} />;
  return (
    <>
      {beside ? (
        <View style={s.beside}>
          <Table {...size} near={0} />
          {paperOnTable}
          <ScrollView ref={page} style={s.fill} {...pullControl(pull, 0, "night")}>
            {words}
          </ScrollView>
        </View>
      ) : (
        <ScrollView
          ref={page}
          scrollEnabled={!held}
          {...watches}
          {...pullControl(pull, 0, "night")}
        >
          {table}
          {paperOnTable}
          {words}
        </ScrollView>
      )}
      <SameSpot spots={same} onClose={() => setSame(null)} onChoose={fromList} />
    </>
  );
}

/** Places without a picture of where they are, on the same table. */
function Places({
  size,
  pull,
  children,
}: Pick<Shown, "size" | "pull"> & Readonly<{ children: ReactNode }>) {
  return (
    <>
      <Table {...size} near={0} />
      <PageBody scroll pull={pull} sides={0} edge={0}>
        <View style={[s.places, { paddingTop: overPaper(size.width) }]}>{children}</View>
      </PageBody>
    </>
  );
}

/** What is at a place of this name: its quests, and what is on there today. */
function useAt(told: Told, sessions: readonly MemberSession[]): AtOf {
  const zone = useZone();
  const now = useClock();
  const { language } = told;
  return useCallback(
    (name) => ({
      quests: questsAt(name, told),
      sessions: sessionsAt(name, sessions, {
        now,
        language,
        dayOf: (at) => toLocalInput(new Date(at), zone).slice(0, 10),
      }),
      zone,
    }),
    [told, sessions, zone, now, language],
  );
}

/** An event whose organizer has not made a map: the places its quests name, or the way to the quests. */
function NoMap({
  told,
  atOf,
  eventId,
  ...frame
}: Readonly<{ told: Told; atOf: AtOf }> & Pick<Shown, "eventId" | "size" | "pull">) {
  const { t } = useI18n();
  const spots = useMemo(() => namedPlaces(told).map(namedSpot), [told]);
  return (
    <Places {...frame}>
      {spots.length === 0 ? (
        <StateView
          pose="search"
          title={t("mapsView.empty")}
          action={{ label: t("nav.quests"), onPress: () => openWay("quests", eventId) }}
        />
      ) : (
        <PlaceCards spots={spots} atOf={atOf} eventId={eventId} chosen={undefined} />
      )}
    </Places>
  );
}

/** The outline of a map while it is read for the first time. */
const Outline = ({ size }: Pick<Shown, "size">) => (
  <Loading>
    <View style={s.outline}>
      <Bone height={Math.min(size.width * 0.75, size.height * 0.6)} radius={6} />
      <Bone height={120} radius={20} />
    </View>
  </Loading>
);

/** The page itself: which map, and what of it. */
function EventMap({
  asked,
  frame,
}: Readonly<{ asked: Asked; frame: (body: ReactNode) => ReactNode }>) {
  const { t, language } = useI18n();
  const { eventId } = useEvent();
  const { maps, sessions, told } = useEventMap(eventId);
  const { chosen, setChosen } = useChosen(asked);
  const atOf = useAt(told, sessions);
  const { data } = maps;
  const map = data === null ? undefined : shownMap(data, chosen, told.next);
  const spots = useMemo(
    () => (data === null || map === undefined ? [] : spotsOf(map, data, told)),
    [data, map, told],
  );
  const pick = useCallback((pin: string) => setChosen({ map: map?.id, pin }), [map?.id, setChosen]);
  const choices = data?.maps.map(({ id, name }) => ({ id, label: textIn(name, language) })) ?? [];
  const switcher = (
    <Choices
      choices={choices}
      chosen={map?.id ?? ""}
      onChoose={(id) => setChosen({ map: id })}
      label={t("nav.map")}
    />
  );
  return frame(
    <Night count={switcher}>
      {(size) => (
        <Loaded read={maps} outline={<Outline size={size} />}>
          {(all) => {
            const shared = { eventId, size, pull: maps, atOf };
            if (map === undefined) return <NoMap told={told} {...shared} />;
            const { next } = told;
            const shown = {
              ...shared,
              data: all,
              map,
              spots,
              next,
              picked: chosen.pin,
              onPick: pick,
            };
            if (map.image !== undefined && map.image !== null)
              return <PaperMap key={map.id} {...shown} />;
            return (
              <Places key={map.id} {...shared}>
                <PlaceCards spots={spots} atOf={atOf} eventId={eventId} chosen={chosen.pin} />
              </Places>
            );
          }}
        </Loaded>
      )}
    </Night>,
  );
}

/** The Map tab (FR-821 to FR-827): where the quests, the places and the services of the event are. */
export function MapTab({ asked }: Readonly<{ asked: Asked }>) {
  const { t } = useI18n();
  const { eventId } = useEvent();
  return (
    <EventMap
      key={eventId}
      asked={asked}
      frame={(body) => (
        <EventScreen flush title={t("nav.map")}>
          {body}
        </EventScreen>
      )}
    />
  );
}

/** The same over the tabs, for an event that has no Map in its bar. */
export function MapOver({ asked }: Readonly<{ asked: Asked }>) {
  const { t } = useI18n();
  const { eventId } = useEvent();
  return (
    <EventMap
      key={eventId}
      asked={asked}
      frame={(body) => (
        <EventPage title={t("nav.map")}>
          <View style={s.over}>{body}</View>
        </EventPage>
      )}
    />
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  table: { position: "absolute", top: 0, start: 0, end: 0, overflow: "hidden" },
  wall: { position: "absolute", start: 0, end: 0 },
  top: { overflow: "hidden" },
  paper: { paddingHorizontal: TABLE, gap: 6 },
  beside: { flex: 1, flexDirection: "row" },
  under: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 48,
    paddingHorizontal: 6,
  },
  fact: { flex: 1 },
  scan: { paddingHorizontal: 6 },
  words: { gap: 16, paddingHorizontal: 18, paddingTop: 6, paddingBottom: 34 },
  places: { paddingHorizontal: 18, paddingBottom: 34, flexGrow: 1 },
  outline: { gap: 16, padding: 18 },
  over: { flex: 1, marginHorizontal: -18, marginBottom: -10 },
});
