import { EXPEDITION as c } from "@questify/shared";
import { useState, type ReactNode } from "react";
import {
  Animated,
  StyleSheet,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Pull } from "#src/api/use-fresh.ts";
import { NightBar } from "#src/components/NightBar.tsx";
import { useBottomEdge } from "#src/components/PageBody.tsx";
import { PageHeader } from "#src/components/PageHeader.tsx";
import { pullControl } from "#src/components/pull-control.tsx";
import { SignalFrame, SignalStrip } from "#src/components/SignalStrip.tsx";
import { OnTone } from "#src/components/Tone.tsx";
import { EventBar, PausedNote } from "#src/event/EventBar.tsx";
import { PAGE } from "#src/event/stage.ts";
import { PlatformNotices } from "#src/home/PlatformNotices.tsx";
import { useReduceMotion } from "#src/motion/settings.ts";
import { nativeDriver } from "#src/motion/timing.ts";
import { PracticeStrip } from "#src/operator/PracticeStrip.tsx";
import { CEILING, GROUND } from "#src/screens/CharacterStage.tsx";
import { hallWidth } from "#src/screens/stage-room.ts";

/** The widest the painting gets, and the column of what lies under it. */
export const WIDEST_STAGE = 560;
export const COLUMN = 640;
/** How far the paper lies over the floor of the stage. */
export const LAP = 26;
/** The dark goes on above the painting, for a phone that lets a page be pulled past its top. */
const PULL = 600;
/** In a wide window the walls beside the painting fade into the dark, and so does what goes on under a header. */
const WALL = 96;
const EAVES = 22;

/** How wide the stage is in this window. */
export const useStageWidth = (): number => hallWidth(useWindowDimensions(), WIDEST_STAGE);

type Head = Parameters<typeof PageHeader>[0];

/**
 * The top of a page that begins with the stage: its title and what it lets you do, or on the player's own page in an event
 * the bar of that event, on the dark over the arch. It stays where it is.
 */
export function StageHead({ head }: Readonly<{ head: Head | "event" }>) {
  const { top } = useSafeAreaInsets();
  return (
    <View style={[s.head, { paddingTop: top }]}>
      <OnTone tone="night">
        <View style={s.column}>
          {head === "event" ? (
            <EventBar own />
          ) : (
            <View style={s.title}>
              <PageHeader large={head.back === undefined} {...head} />
              <PracticeStrip />
              <PlatformNotices />
            </View>
          )}
          <View style={s.strips}>
            <SignalStrip below={8} />
            {head === "event" ? <PausedNote /> : null}
          </View>
        </View>
      </OnTone>
    </View>
  );
}

/** From the edge of a painting inwards, how much of the dark lies over it. */
const SHADES = [1, 0.86, 0.7, 0.53, 0.38, 0.25, 0.14, 0.06];

/** Over one edge of a painting the dark comes in step by step, so nobody sees where it ends. */
export const Shade = ({ side }: Readonly<{ side: "start" | "end" | "top" }>) => (
  <View pointerEvents="none" style={s[side]}>
    {SHADES.map((shade) => (
      <View key={shade} style={[s.shade, { opacity: shade }]} />
    ))}
  </View>
);

/** The stage in its window: as wide as a phone, in the middle of anything wider. */
export function StageHall({ width, children }: Readonly<{ width: number; children: ReactNode }>) {
  const wide = useWindowDimensions().width > width;
  return (
    <OnTone tone="night">
      <View style={[s.floor, wide && s.dark]}>
        <View style={[s.hall, { width }]}>
          {children}
          {wide ? (
            <>
              <Shade side="start" />
              <Shade side="end" />
            </>
          ) : null}
        </View>
      </View>
    </OnTone>
  );
}

/** The painting goes up slower than the page, so the paper seems to lie in front of it. */
function useDrift() {
  const [y] = useState(() => new Animated.Value(0));
  const moves = useReduceMotion() === false;
  const onScroll = Animated.event<NativeSyntheticEvent<NativeScrollEvent>>(
    [{ nativeEvent: { contentOffset: { y } } }],
    { useNativeDriver: nativeDriver },
  );
  const translateY = y.interpolate({
    inputRange: [0, 600],
    outputRange: [0, 170],
    extrapolateLeft: "clamp",
  });
  return { onScroll, drift: moves ? { transform: [{ translateY }] } : undefined };
}

/**
 * A page that begins with the stage a player stands on (ADR-844): a dark header that stays, the stage, and over its floor,
 * like a sheet of paper, everything else.
 */
export function StagePage({
  head,
  stage,
  pull,
  children,
}: Readonly<{
  head: Head | "event";
  stage: ReactNode;
  pull?: Pull | undefined;
  children: ReactNode;
}>) {
  const { onScroll, drift } = useDrift();
  const edge = useBottomEdge();
  const width = useStageWidth();
  return (
    <View style={s.page}>
      <NightBar />
      <SignalFrame>
        <StageHead head={head} />
        <Animated.ScrollView
          onScroll={onScroll}
          scrollEventThrottle={16}
          contentContainerStyle={s.all}
          {...pullControl(pull, 0, "night")}
          style={s.fill}
        >
          <View style={s.above} />
          <Animated.View style={drift}>
            <StageHall width={width}>
              {stage}
              <View style={s.lap} />
            </StageHall>
          </Animated.View>
          <View style={s.paper}>
            <View style={[s.column, s.rows, { paddingBottom: 32 + edge }]}>{children}</View>
          </View>
        </Animated.ScrollView>
      </SignalFrame>
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.paper },
  fill: { flex: 1 },
  all: { flexGrow: 1 },
  head: { backgroundColor: CEILING, zIndex: 1 },
  column: { width: "100%", maxWidth: COLUMN, alignSelf: "center" },
  title: { paddingHorizontal: PAGE, paddingTop: 10, gap: 10 },
  strips: { paddingHorizontal: PAGE },
  above: {
    position: "absolute",
    top: -PULL,
    start: 0,
    end: 0,
    height: PULL + 1,
    backgroundColor: CEILING,
  },
  floor: { backgroundColor: GROUND },
  dark: { backgroundColor: CEILING },
  hall: { alignSelf: "center", backgroundColor: GROUND },
  lap: { height: LAP },
  start: { position: "absolute", top: 0, bottom: 0, start: 0, width: WALL, flexDirection: "row" },
  end: {
    position: "absolute",
    top: 0,
    bottom: 0,
    end: 0,
    width: WALL,
    flexDirection: "row-reverse",
  },
  top: { position: "absolute", top: 0, start: 0, end: 0, height: EAVES },
  shade: { flex: 1, backgroundColor: CEILING },
  paper: {
    flexGrow: 1,
    marginTop: -LAP,
    borderTopStartRadius: LAP,
    borderTopEndRadius: LAP,
    backgroundColor: c.paper,
  },
  rows: { paddingHorizontal: PAGE, paddingTop: 14, gap: 22 },
});
