import { useIsFocused } from "expo-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Animated,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type ViewStyle,
} from "react-native";
import type { Pull } from "#src/api/use-fresh.ts";
import {
  ON_TOP,
  UNDER_LAST,
  footOf,
  riseOf,
  seatOf,
  seatOn,
  seatTop,
  wordsWidth,
  type ClimbPlan,
  type Rise,
} from "#src/climb/climb-plan.ts";
import { ClimbRow, type Columns } from "#src/climb/ClimbRow.tsx";
import { placeColumn, scoreColumn } from "#src/climb/columns.ts";
import type { NextPlace } from "#src/climb/next-place.ts";
import { Stairs } from "#src/climb/Stairs.tsx";
import { LANDED } from "#src/climb/use-landing.ts";
import { useOwnClimb, type OwnClimb } from "#src/climb/use-own-climb.ts";
import { ENDS_AT_ITS_SIDES } from "#src/components/ends-at-its-sides.ts";
import { pullControl } from "#src/components/pull-control.tsx";
import { useOpenSheets } from "#src/components/sheet-count.ts";
import { TextRoom } from "#src/components/TextRoom.tsx";
import type { ShownRow } from "#src/event/ranking.ts";
import { Podium } from "#src/event/RankingPodium.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { Enter } from "#src/motion/Enter.tsx";
import { evenly } from "#src/motion/plan.ts";
import { Settle } from "#src/motion/Settle.tsx";
import { beat } from "#src/motion/timing.ts";
import { useAfter } from "#src/motion/use-after.ts";
import { LARGEST } from "#src/trail/Scene.tsx";

/** How far from the edge of the terrace the first three stand, as a share of the room above it. */
const STANDING = 0.04;

type Stage = Readonly<{
  plan: ClimbPlan;
  /** From the top of the climb down to the page's lower edge, the phone's own edge included. */
  height: number;
}>;

/** Everything on the stairs keeps to the middle of a wide window. */
function useMiddle(): ViewStyle {
  const { width } = useWindowDimensions();
  const side = (width - wordsWidth(width)) / 2;
  return { start: side, end: side };
}

/** The stairs with what stands on them. They fit the screen; only a very low window, or a very large text, scrolls. */
export function Flight({
  plan,
  height,
  steps,
  edge,
  pull,
  children,
}: Stage &
  Readonly<{ steps: number; edge: number; pull?: Pull | undefined; children: ReactNode }>) {
  const needed = (steps === 0 ? plan.line : footOf(plan, steps - 1) + UNDER_LAST) + edge;
  return (
    <ScrollView
      contentContainerStyle={[{ height: Math.max(height, needed) }, ENDS_AT_ITS_SIDES]}
      showsVerticalScrollIndicator={false}
      {...pullControl(pull)}
    >
      <TextRoom most={LARGEST}>{children}</TextRoom>
    </ScrollView>
  );
}

/** What stands on one step. When the order changes it glides to its new one. */
export function OnStep({
  plan,
  index,
  move,
  when = true,
  over = false,
  children,
}: Readonly<{
  plan: ClimbPlan;
  index: number;
  move?: Animated.AnimatedInterpolation<number> | undefined;
  when?: boolean;
  over?: boolean;
  children: ReactNode;
}>) {
  const top = seatTop(plan, index);
  const middle = useMiddle();
  return (
    <View style={[s.step, middle, { top, height: seatOn(plan, index) }, over && s.over]}>
      <Settle index={top} height={1}>
        <Animated.View style={move === undefined ? null : { transform: [{ translateY: move }] }}>
          <Enter index={evenly(index, plan.steps)} when={when}>
            {children}
          </Enter>
        </Animated.View>
      </Settle>
    </View>
  );
}

/** Where a row is while the player comes up: they themselves step by step, and whoever they pass one step down. */
function moveOf(
  { from, to }: Rise,
  plan: ClimbPlan,
  index: number,
  left: Animated.Value,
): Animated.AnimatedInterpolation<number> | undefined {
  if (from === to || index < to || index > from) return undefined;
  if (index === to) {
    const steps = Array.from({ length: from - to + 1 }, (_, step) => step);
    return left.interpolate({
      inputRange: steps,
      outputRange: steps.map((step) => footOf(plan, to + step) - footOf(plan, to)),
    });
  }
  return left.interpolate({
    inputRange: [index - to - 1, index - to],
    outputRange: [0, footOf(plan, index - 1) - footOf(plan, index)],
    extrapolate: "clamp",
  });
}

type Looked = Readonly<{
  rows: readonly ShownRow[];
  /** The first look at it: the first three take their places in front of the player. */
  opening: boolean;
  /** The place this phone last showed the player; undefined when there is none to come up from. */
  shown: number | undefined;
  /** The player stands where they belong, their way up included. */
  onArrived: () => void;
}>;

type OwnWay = Readonly<{
  left: Animated.Value;
  /** The way while the player is on it; null before and after. */
  walks: Rise | null;
  /** How many places further down their number still stands. */
  behind: number;
  /** How many places they came up, once they are there. */
  climbed: number;
}>;

function ownWay(rise: Rise | null, { left, toGo, arrived }: OwnClimb): OwnWay {
  if (rise === null || arrived) return { left, walks: null, behind: 0, climbed: rise?.places ?? 0 };
  const behind = Math.round((rise.places * toGo) / (rise.from - rise.to));
  return { left, walks: rise, behind, climbed: 0 };
}

/** The player's own way up, and when everybody else is there. It plays while the page is looked at. */
function useWay({
  rows,
  plan,
  opening,
  shown,
  onArrived,
}: Looked & Pick<Stage, "plan">): OwnWay & Readonly<{ begun: boolean }> {
  const [rise] = useState(() => riseOf(shown, rows, plan.onTop));
  const focused = useIsFocused();
  const covered = useOpenSheets() > 0;
  const first = opening && plan.onTop;
  const climb = useOwnClimb({
    rise,
    watched: focused && !covered,
    after: first ? LANDED : beat.reveal,
  });
  const begun = useAfter(true, first ? beat.reveal : 0);
  const { arrived } = climb;
  const tell = useRef(onArrived);
  tell.current = onArrived;
  useEffect(() => {
    if (arrived) tell.current();
  }, [arrived]);
  return { ...ownWay(rise, climb), begun };
}

/** One player on their step, on the way up to it while they climb. */
function Climber({
  row,
  index,
  plan,
  columns,
  next,
  way: { left, walks, behind, climbed, begun },
}: Readonly<{
  row: ShownRow;
  index: number;
  plan: ClimbPlan;
  columns: Columns;
  next: NextPlace | null;
  way: ReturnType<typeof useWay>;
}>) {
  const own = row.isMe;
  const seat = seatOf(plan);
  return (
    <OnStep
      plan={plan}
      index={index}
      when={begun}
      over={own}
      move={walks === null ? undefined : moveOf(walks, plan, index, left)}
    >
      <ClimbRow
        row={row}
        seat={seat}
        higher={seatOn(plan, index) - seat}
        columns={columns}
        place={own ? row.rank + behind : row.rank}
        climbed={own ? climbed : 0}
        way={{ next: own ? next : null, there: walks === null }}
      />
    </OnStep>
  );
}

/** The step that shines: the player's own, or the one that waits for them. */
function litStep(below: readonly ShownRow[], waits: boolean): number | null {
  const own = below.findIndex((row) => row.isMe);
  if (own >= 0) return own;
  return waits ? below.length : null;
}

/** The ranking as a way up to the gate (FR-601 to FR-606): the first three before it, everybody else on a step. */
export function Climb({
  plan,
  height,
  edge,
  scores,
  next,
  pull,
  last,
  ...looked
}: Stage &
  Looked &
  Readonly<{
    edge: number;
    /** The event shows scores beside the places. */
    scores: boolean;
    /** What the player's own step says about the place before it. */
    next: NextPlace | null;
    pull?: Pull | undefined;
    /** What stands on the step under the last row. */
    last?: ReactNode;
  }>) {
  const { rows, opening } = looked;
  const { language } = useI18n();
  const middle = useMiddle();
  const way = useWay({ ...looked, plan });
  const waits = last !== undefined;
  const below = rows.slice(plan.onTop ? ON_TOP : 0);
  const steps = below.length + (waits ? 1 : 0);
  // The number of a player who climbs begins at the place they come from.
  const places = [looked.shown ?? 0, ...below.map(({ rank }) => rank)];
  const columns = { places: placeColumn(places, language), scores: scoreColumn(below, language) };
  const light = {
    on: way.begun,
    own: litStep(below, waits),
    rise: way.walks,
    left: way.left,
  };
  return (
    <Flight plan={plan} height={height} steps={steps} edge={edge} pull={pull}>
      <Stairs plan={plan} height={height} light={light} />
      {plan.onTop ? (
        <View style={[s.top, middle]}>
          <Podium
            top={rows.slice(0, ON_TOP)}
            height={plan.line * (1 - STANDING)}
            withScores={scores}
            rises={opening}
            climbed={way.climbed}
          />
        </View>
      ) : null}
      {below.map((row, index) => (
        <Climber key={row.key} {...{ row, index, plan, columns, next, way }} />
      ))}
      {waits ? (
        <OnStep plan={plan} index={below.length} when={way.begun} over>
          {last}
        </OnStep>
      ) : null}
    </Flight>
  );
}

const s = StyleSheet.create({
  step: { position: "absolute" },
  over: { zIndex: 2 },
  top: { position: "absolute", top: 0 },
});
