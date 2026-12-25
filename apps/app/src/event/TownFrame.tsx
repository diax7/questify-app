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
import { pullControl } from "#src/components/pull-control.tsx";
import { SignalStrip } from "#src/components/SignalStrip.tsx";
import { EventBar } from "#src/event/EventBar.tsx";
import { PAGE, stageFor, WIDEST, type Stage } from "#src/event/stage.ts";
import type { Light } from "#src/event/town-light.ts";
import { Town } from "#src/event/Town.tsx";
import { HoldProvider, usePageHold } from "#src/event/use-hold.ts";
import { useReduceMotion } from "#src/motion/settings.ts";
import { nativeDriver } from "#src/motion/timing.ts";

/** The page's place in its scroll: the header turns to paper and shows the event's name once the big one has left. */
function useScroll(leaves: number, told: (y: number) => void) {
  const [y] = useState(() => new Animated.Value(0));
  const [past, setPast] = useState(false);
  const onScroll = Animated.event([{ nativeEvent: { contentOffset: { y } } }], {
    useNativeDriver: nativeDriver,
    listener: ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
      told(nativeEvent.contentOffset.y);
      setPast(nativeEvent.contentOffset.y > leaves);
    },
  });
  return { y, past, onScroll };
}

/** Slides the town up slower than the page, so the cards seem to stand in front of it. */
function useDrift(y: Animated.Value, tall: boolean) {
  const moves = useReduceMotion() === false;
  if (!tall || !moves) return undefined;
  const drift = y.interpolate({
    inputRange: [0, 600],
    outputRange: [0, 170],
    extrapolateLeft: "clamp",
  });
  return { transform: [{ translateY: drift }] };
}

/** How tall the event's bar is, which floats over the town on a phone held upright. */
const BAR = 60;

/**
 * The page with the town at its top (ADR-844): the picture, what scrolls in front of it, and the event's bar, which floats
 * over the sky on a phone and stands above the picture on a wide screen.
 */
export function TownFrame({
  eventId,
  light,
  pull,
  children,
}: Readonly<{
  eventId: string;
  /** Left out while it is not known; the town then stands as it was last seen. */
  light?: Light | undefined;
  pull?: Pull | undefined;
  children: (stage: Stage) => ReactNode;
}>) {
  const { top, bottom } = useSafeAreaInsets();
  const stage = stageFor(useWindowDimensions(), top, bottom);
  const tall = stage.shape === "tall";
  const leaves = stage.words - top - 30;
  // A wide page has two halves: what moves it for one of them would move the other one as well.
  const { page, hold, tells } = usePageHold(tall ? leaves : Number.POSITIVE_INFINITY);
  const { y, past, onScroll } = useScroll(leaves, hold.scrolled);
  const drift = useDrift(y, tall);
  const paper = y.interpolate({
    inputRange: [stage.words * 0.35, stage.words * 0.8],
    outputRange: [0, 1],
    extrapolate: "clamp",
  });
  return (
    <View style={s.page}>
      {tall ? null : (
        <View style={[s.widest, { paddingTop: top }]}>
          <EventBar />
          <View style={s.signal}>
            <SignalStrip below={10} />
          </View>
        </View>
      )}
      <Animated.ScrollView
        ref={page}
        {...tells}
        onScroll={onScroll}
        scrollEventThrottle={16}
        {...pullControl(pull, tall ? top + BAR : 0)}
        style={s.fill}
      >
        <Animated.View style={[s.scene, tall ? null : s.centred, drift]}>
          <Town eventId={eventId} stage={stage} light={light} />
        </Animated.View>
        <View style={s.content}>
          <HoldProvider value={hold}>{children(stage)}</HoldProvider>
        </View>
      </Animated.ScrollView>
      {tall ? (
        <View style={[s.over, { paddingTop: top }]}>
          <EventBar paper={paper} named={past} />
          <View pointerEvents="none" style={s.signal}>
            <SignalStrip />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.paper },
  fill: { flex: 1 },
  widest: { width: "100%", maxWidth: WIDEST, alignSelf: "center" },
  over: { position: "absolute", top: 0, left: 0, right: 0 },
  signal: { paddingHorizontal: PAGE },
  scene: { position: "absolute", top: 0, left: 0, right: 0 },
  centred: { alignItems: "center" },
  content: { width: "100%", maxWidth: WIDEST, alignSelf: "center", paddingBottom: 44 },
});
