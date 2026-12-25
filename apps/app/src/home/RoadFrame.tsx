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
import { DayBar, NightBar } from "#src/components/NightBar.tsx";
import { pullControl } from "#src/components/pull-control.tsx";
import { SignalFrame, SignalStrip } from "#src/components/SignalStrip.tsx";
import { OnTone } from "#src/components/Tone.tsx";
import { PAGE } from "#src/event/stage.ts";
import { useClock } from "#src/event/use-clock.ts";
import { Crossroads, GROUND, useSkies } from "#src/home/Crossroads.tsx";
import { GroundContext } from "#src/home/ground.ts";
import { BAR, COLUMN, roadFor, type Looks, type Road } from "#src/home/road.ts";
import { skyAt } from "#src/home/sky.ts";
import { usePan } from "#src/home/use-pan.ts";
import { useReduceMotion } from "#src/motion/settings.ts";
import { nativeDriver } from "#src/motion/timing.ts";

/** The painting goes up slower than the page, so the cards seem to stand in front of it. */
function useScroll() {
  const [y] = useState(() => new Animated.Value(0));
  const moves = useReduceMotion() === false;
  const onScroll = Animated.event<NativeSyntheticEvent<NativeScrollEvent>>(
    [{ nativeEvent: { contentOffset: { y } } }],
    { useNativeDriver: nativeDriver },
  );
  const drift = moves
    ? {
        transform: [
          {
            translateY: y.interpolate({
              inputRange: [0, 600],
              outputRange: [0, 170],
              extrapolateLeft: "clamp",
            }),
          },
        ],
      }
    : undefined;
  return { y, onScroll, drift };
}

/**
 * The page that stands at the crossroads (ADR-844): the painting of the hour, what scrolls in front of it, and a header
 * that floats in its sky and takes the colour of the ground once words pass under it. It is a frame of its own, because
 * its place moves with the page; `Screen`'s `backdrop` is a place that stands still behind one.
 */
export function RoadFrame({
  looks,
  lit,
  scene,
  notes,
  pull,
  bar,
  children,
}: Readonly<{
  looks: Looks;
  /** Whether an event is on: the lantern in the gate burns or is out. Left out, the gate is as it is painted. */
  lit?: boolean | undefined;
  /** Who stands in the place itself, behind the cards: in a `Directed` box, because the painting never mirrors. */
  scene?: ((road: Road) => ReactNode) | undefined;
  /** How much room is taken by what is said between the place and the first card (`notesRoom`). */
  notes?: number;
  pull?: Pull | undefined;
  bar: ReactNode;
  children: (road: Road) => ReactNode;
}>) {
  const safe = useSafeAreaInsets();
  const road = roadFor(useWindowDimensions(), safe, looks, notes);
  const skies = useSkies(skyAt(new Date(useClock())));
  const pan = usePan(looks, road);
  const { y, onScroll, drift } = useScroll();
  const day = skies.light === "day";
  const ground = GROUND[skies.light];
  const under = y.interpolate({ inputRange: [6, 46], outputRange: [0, 1], extrapolate: "clamp" });
  return (
    <View style={[s.page, { backgroundColor: ground }]}>
      {day ? <DayBar /> : <NightBar />}
      <OnTone tone={day ? "paper" : "night"}>
        <SignalFrame>
          <Animated.ScrollView
            onScroll={onScroll}
            scrollEventThrottle={16}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={s.all}
            {...pullControl(pull, safe.top + BAR)}
            style={s.fill}
          >
            {/* The strip about the connection floats under the header. This is its unseen twin: the whole place goes
                down by it, and no word in the sky ever lies under the strip. */}
            <View aria-hidden pointerEvents="none" style={[s.signal, s.unseen]}>
              <SignalStrip />
            </View>
            <View style={s.place}>
              <Animated.View style={[StyleSheet.absoluteFill, drift]}>
                <Crossroads road={road} pan={pan} skies={skies} lit={lit} />
                {scene?.(road)}
              </Animated.View>
              <GroundContext value={ground}>
                <View style={s.column}>{children(road)}</View>
              </GroundContext>
            </View>
          </Animated.ScrollView>
          <View style={[s.over, { paddingTop: safe.top }]}>
            <Animated.View
              pointerEvents="none"
              style={[StyleSheet.absoluteFill, { backgroundColor: ground, opacity: under }]}
            />
            <View style={s.bar}>{bar}</View>
            <View pointerEvents="none" style={s.signal}>
              <SignalStrip />
            </View>
          </View>
        </SignalFrame>
      </OnTone>
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1 },
  fill: { flex: 1 },
  all: { flexGrow: 1 },
  place: { flexGrow: 1 },
  column: {
    width: "100%",
    maxWidth: COLUMN + PAGE * 2,
    alignSelf: "center",
    paddingHorizontal: PAGE,
    paddingBottom: 44,
  },
  over: { position: "absolute", top: 0, start: 0, end: 0 },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: BAR,
    width: "100%",
    maxWidth: COLUMN + PAGE * 2,
    alignSelf: "center",
    paddingHorizontal: 14,
  },
  signal: { paddingHorizontal: PAGE, alignItems: "center" },
  unseen: { opacity: 0 },
});
