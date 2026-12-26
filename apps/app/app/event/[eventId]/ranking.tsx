import { formatNumber } from "@questify/shared";
import { useEffect, useState } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { keyValueStore } from "#src/api/app-session.ts";
import { useSignal } from "#src/api/signal.ts";
import { Art } from "#src/art/Art.tsx";
import { Guide } from "#src/art/Guide.tsx";
import { Climb } from "#src/climb/Climb.tsx";
import { climbKind, type ClimbKind } from "#src/climb/climb-kind.ts";
import { ClimbNight } from "#src/climb/ClimbNight.tsx";
import { climbPlan, gatePlan, seatOf, standsApart, type ClimbPlan } from "#src/climb/climb-plan.ts";
import { AtTheGate, Dark, EmptyStairs } from "#src/climb/ClimbStates.tsx";
import { nextPlace, type NextPlace } from "#src/climb/next-place.ts";
import { NoPlace } from "#src/climb/NoPlace.tsx";
import { recallPlace, usePlaceMemory } from "#src/climb/place-memory.ts";
import { PrizesButton } from "#src/climb/Prizes.tsx";
import { useKnownLook } from "#src/climb/use-known-look.ts";
import { useRanking, type RankingRead } from "#src/climb/use-ranking.ts";
import { useResults, type Results } from "#src/climb/use-results.ts";
import { useShownPlace } from "#src/climb/use-shown-place.ts";
import { useBottomEdge } from "#src/components/PageBody.tsx";
import { Segmented } from "#src/components/Segmented.tsx";
import { useSaysLost } from "#src/components/SignalStrip.tsx";
import { Failed, StateView } from "#src/components/StateView.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { useEvent } from "#src/event/EventContext.tsx";
import { EventPage } from "#src/event/EventScreen.tsx";
import type { Ranking } from "#src/event/home-api.ts";
import { rankingRows, type ShownRow } from "#src/event/ranking.ts";
import { PAGE } from "#src/event/stage.ts";
import { openWay } from "#src/event/ways.ts";
import { useI18n } from "#src/i18n/provider.tsx";

/** The page is never wider than this; the stairs run on to the edges of a wider window. */
const WIDEST = 820;
/** How many steps wait for somebody while the ranking is on its way. */
const TOP_TEN = 10;

/** In a window narrower than this, a number with thousands would take the title's last letter into a line of its own. */
const NARROW = 340;

/** How many take part, and what the places win. */
function HeaderEnd({ ranking }: Readonly<{ ranking: Ranking | null }>) {
  const { t, language } = useI18n();
  const { width } = useWindowDimensions();
  const count = ranking?.total ?? 0;
  const fits = width >= NARROW || count < 1000;
  const number = formatNumber(count, language);
  return (
    <>
      {count === 0 || !fits ? null : (
        <View accessible role="img" aria-label={t("board.count", { count: number })}>
          <Tag icon="people" label={number} />
        </View>
      )}
      {ranking === null ? null : <PrizesButton />}
    </>
  );
}

type Room = Readonly<{ width: number; height: number; edge: number }>;
type Scene = Readonly<{
  kind: ClimbKind;
  rows: readonly ShownRow[];
  /** The player has no points yet and can still start: a step of their own waits for them. */
  noPlace: boolean;
  /** Points can still be earned. */
  live: boolean;
  plan: ClimbPlan;
}>;

/** How a kind of page lies in its room. */
function sceneOf(
  kind: ClimbKind,
  ranking: Ranking | null,
  { live, ...given }: Readonly<{ live: boolean; room: number; width: number; podium: boolean }>,
): Scene {
  const none = { kind, rows: [], noPlace: false, live } as const;
  // When it cannot be read the stairs stay as they are: it asks again by itself, and then they stand where they will.
  if (kind === "waiting" || kind === "failed")
    return { ...none, plan: climbPlan({ ...given, rows: TOP_TEN, apart: false, own: -1 }) };
  if (kind !== "players" || ranking === null)
    return { ...none, plan: gatePlan(given.room, given.width) };
  const rows = rankingRows(ranking);
  const noPlace = live && ranking.me === null;
  const plan = climbPlan({
    ...given,
    rows: rows.length + (noPlace ? 1 : 0),
    apart: noPlace || standsApart(rows),
    own: rows.findIndex((row) => row.isMe),
  });
  return { kind, rows, noPlace, live, plan };
}

/** What the page shows now. */
function useScene(
  read: RankingRead,
  { results, live }: Readonly<{ results: Results; live: boolean }>,
  { width, height, edge }: Room,
): Scene {
  const { eventId, layout } = useEvent();
  const memory = usePlaceMemory(eventId);
  const lost = useSignal() === "lost";
  useEffect(() => void recallPlace(keyValueStore, eventId), [eventId]);
  const styled = useKnownLook(read.ranking !== null);
  const kind = climbKind(read, { lost, ready: memory !== null && styled, results });
  return sceneOf(kind, read.ranking, {
    live,
    room: height - edge,
    width,
    podium: layout.looks.ranking.layout === "podium",
  });
}

/** What the player's own step says while points can still be earned; in today's list it is counted from today's. */
const nextOf = (ranking: Ranking | null, { live, rows }: Scene): NextPlace | null =>
  live ? nextPlace(rows, ranking?.me?.nextScore ?? null) : null;

/** The climbs opened since the app started: only the first look lets the first three take their places. */
const opened = new Set<string>();

/** The players on the stairs. The phone notes where it showed its own, so it can show them come up the next time. */
function Players({ read, scene, room }: Readonly<{ read: RankingRead; scene: Scene; room: Room }>) {
  const { eventId } = useEvent();
  const { rows, noPlace, plan } = scene;
  const { scope, ranking } = read;
  const [opening] = useState(!opened.has(eventId));
  useEffect(() => void opened.add(eventId), [eventId]);
  // Today's list has places of its own, and nobody comes up in it.
  const whole = scope === "event";
  const { from, onArrived } = useShownPlace(eventId, whole ? ranking?.me?.rank : undefined);
  const next = nextOf(ranking, scene);
  return (
    <Climb
      rows={rows}
      plan={plan}
      height={room.height}
      edge={room.edge}
      scores={ranking?.scores === true}
      next={next}
      opening={opening}
      shown={whole ? from : undefined}
      onArrived={onArrived}
      pull={read}
      last={
        noPlace ? (
          <NoPlace seat={seatOf(plan)} onStart={() => openWay("quests", eventId)} />
        ) : undefined
      }
    />
  );
}

/** The gate with nobody on the stairs, and why. */
function Quiet({
  read,
  scene: { kind, live, plan },
  room,
}: Readonly<{ read: RankingRead; scene: Scene; room: Room }>) {
  const { t } = useI18n();
  const { eventId } = useEvent();
  const lost = useSignal() === "lost";
  useSaysLost(kind === "failed" && lost);
  const figure = Math.min(150, plan.line * 0.62);
  const gate = { line: plan.line, edge: room.edge, pull: read };
  if (kind === "failed")
    return (
      <AtTheGate {...gate}>
        <Failed onRetry={read.again} size="section" />
      </AtTheGate>
    );
  if (kind === "off")
    return (
      <AtTheGate {...gate} before={<Art name="podium" size={figure} />}>
        <StateView size="section" title={t("ranking.off")} />
      </AtTheGate>
    );
  if (kind === "soon")
    return (
      <AtTheGate {...gate} before={<Guide pose="crown" size={figure} />}>
        <StateView size="section" title={t("passport.rankPending")} />
      </AtTheGate>
    );
  return (
    <AtTheGate {...gate} before={<Guide pose="crown" size={figure} />}>
      <StateView
        size="section"
        title={t(read.scope === "today" ? "ranking.todayEmpty" : "ranking.empty")}
        action={
          live ? { label: t("town.start"), onPress: () => openWay("quests", eventId) } : undefined
        }
      />
    </AtTheGate>
  );
}

/** Who stands on the stairs, or the night that lies on them while nobody does. */
function OnTheStairs({
  read,
  scene,
  room,
}: Readonly<{ read: RankingRead; scene: Scene; room: Room }>) {
  const { kind, plan } = scene;
  const quiet = kind !== "players" && kind !== "waiting";
  return (
    <>
      {kind === "players" ? (
        <Players key={read.scope} read={read} scene={scene} room={room} />
      ) : (
        <EmptyStairs plan={plan} height={room.height} waiting={kind === "waiting"} />
      )}
      <Dark line={plan.line} lies={quiet} />
      {quiet ? <Quiet read={read} scene={scene} room={room} /> : null}
    </>
  );
}

/**
 * The event's ranking (FR-601 to FR-606) as a climb by night: the first three stand before the lit gate, everybody else
 * of the first ten on a step, and the player's own step shines, wherever it is. It fits the screen without scrolling
 * (FR-603) and shows public profile details only (FR-604).
 */
export default function RankingScreen() {
  const { t } = useI18n();
  const { eventId } = useEvent();
  const { status, results, again } = useResults(eventId);
  const read = useRanking(eventId, again);
  const { width } = useWindowDimensions();
  const [height, setHeight] = useState(0);
  const room = { width, height, edge: useBottomEdge() };
  const scene = useScene(read, { results, live: status === "live" }, room);
  const { kind, plan } = scene;
  const final = status === "over" && results === "shown";
  const sides = -(PAGE + Math.max(0, (width - WIDEST) / 2));
  return (
    <EventPage
      title={t(final ? "town.finalRanking" : "nav.ranking")}
      tone="night"
      backdrop={
        <ClimbNight
          below={height - plan.line}
          above={plan.line}
          final={kind === "players" && final}
        />
      }
      action={<HeaderEnd ranking={kind === "off" ? null : read.ranking} />}
    >
      {read.today && kind !== "off" ? (
        <Segmented
          label={t("nav.ranking")}
          choices={[
            { id: "event", label: t("ranking.scopeEvent") },
            { id: "today", label: t("ranking.scopeToday") },
          ]}
          chosen={read.scope}
          onChoose={read.choose}
        />
      ) : null}
      <View
        style={[s.room, { marginHorizontal: sides }]}
        onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}
      >
        {height === 0 ? null : <OnTheStairs read={read} scene={scene} room={room} />}
      </View>
    </EventPage>
  );
}

const s = StyleSheet.create({ room: { flex: 1 } });
