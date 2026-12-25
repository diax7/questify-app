import { EXPEDITION as c } from "@questify/shared";
import { useIsFocused } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Animated, PanResponder, Pressable, StyleSheet, View } from "react-native";
import { SLIDE_MS, showDots, swipeStep } from "#src/event/home-content.ts";
import { placeOf, slideAt, slideRange } from "#src/event/slider.ts";
import { PAGE } from "#src/event/stage.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { useReduceMotion, useScreenReader } from "#src/motion/settings.ts";
import { beat, ease, nativeDriver } from "#src/motion/timing.ts";

/** How far the frame reaches out above and below, so that the shade of a card is not cut off. */
const SHADE = 12;
/** To the sides it reaches to the edges of a phone, where a card that moves leaves, and keeps the next one out of view. */
const BETWEEN = PAGE * 2;

type Way = Readonly<{
  count: number;
  start: number;
  auto: boolean;
  onChange?: (at: number) => void;
}>;

/** Where the row stands and what moves it: the finger, the dots, and time while nobody has touched it. */
function useSlides({ count, start, auto, onChange }: Way) {
  const { rtl } = useI18n();
  const moves = useReduceMotion() === false;
  const reader = useScreenReader();
  const focused = useIsFocused();
  const [width, setWidth] = useState(0);
  const [touched, setTouched] = useState(false);
  const [at, setAt] = useState(start);
  const [place] = useState(() => new Animated.Value(start));
  const goal = useRef(start);
  const moveTo = useCallback(
    (next: number) => {
      goal.current = next;
      setAt(slideAt(next, count));
      Animated.timing(place, {
        toValue: next,
        duration: moves ? beat.reveal : 0,
        easing: ease.out,
        useNativeDriver: nativeDriver,
        isInteraction: false,
      }).start();
    },
    [count, moves, place],
  );
  const told = useRef(onChange);
  told.current = onChange;
  useEffect(() => told.current?.(at), [at]);
  const runs = auto && showDots(count) && moves && reader === false && !touched && focused;
  useEffect(() => {
    if (!runs) return undefined;
    const timer = setInterval(() => moveTo(goal.current + 1), SLIDE_MS);
    return () => clearInterval(timer);
  }, [runs, moveTo]);
  const step = width + BETWEEN;
  const side = rtl ? -1 : 1;
  const responder = useMemo(() => {
    const dragged = (dx: number) => Math.max(-1, Math.min(1, (-side * dx) / step));
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_event, drag) =>
        showDots(count) && Math.abs(drag.dx) > 12 && Math.abs(drag.dx) > Math.abs(drag.dy) * 1.4,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => setTouched(true),
      onPanResponderMove: (_event, drag) => place.setValue(goal.current + dragged(drag.dx)),
      onPanResponderRelease: (_event, drag) =>
        moveTo(goal.current + swipeStep(drag.dx, side === -1)),
      onPanResponderTerminate: () => moveTo(goal.current),
    });
  }, [count, moveTo, place, side, step]);
  const go = (slide: number) => {
    setTouched(true);
    moveTo(placeOf(slide, goal.current, count));
  };
  return { at, go, place, step: side * step, width, setWidth, handlers: responder.panHandlers };
}

function Dots({
  count,
  at,
  go,
}: Readonly<{ count: number; at: number; go: (slide: number) => void }>) {
  const { t } = useI18n();
  return (
    <View style={s.dots}>
      {Array.from({ length: count }, (_, slide) => (
        <Pressable
          key={slide}
          accessibilityRole="button"
          accessibilityLabel={t("home.banner.goTo", { n: slide + 1 })}
          accessibilityState={{ selected: slide === at }}
          hitSlop={{ top: 8, bottom: 8 }}
          onPress={() => go(slide)}
          style={[s.dotRoom, slide === at && s.hereRoom]}
        >
          <View style={[s.dot, slide === at && s.here]} />
        </Pressable>
      ))}
    </View>
  );
}

/**
 * Cards of one height in a row that goes round (FR-1829): it follows the finger, moves on by itself every few seconds until
 * somebody touches it, and stands still without motion, for a screen reader and while another screen is in front. Only the
 * slide in view can be reached. One slide alone is a plain card without dots.
 */
export function Slider({
  count,
  start = 0,
  auto = true,
  onChange,
  slide,
}: Readonly<{
  count: number;
  start?: number;
  auto?: boolean;
  onChange?: (at: number) => void;
  /** Draws one slide; `here` says it is the one in view. */
  slide: (index: number, here: boolean) => ReactNode;
}>) {
  const { at, go, place, step, width, setWidth, handlers } = useSlides({
    count,
    start,
    auto,
    ...(onChange === undefined ? {} : { onChange }),
  });
  const moved = useMemo(() => {
    const round = Animated.modulo(place, count);
    return Array.from({ length: count }, (_, index) => {
      const { inputRange, outputRange } = slideRange(index, count);
      return round.interpolate({
        inputRange: [...inputRange],
        outputRange: outputRange.map((away) => (away - index) * step),
      });
    });
  }, [count, place, step]);
  return (
    <View style={s.slider}>
      <View {...handlers} style={s.frame}>
        <View onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)} style={s.row}>
          {moved.map((translateX, index) => {
            const here = index === at;
            return (
              <Animated.View
                key={index}
                aria-hidden={!here}
                accessibilityElementsHidden={!here}
                importantForAccessibility={here ? "auto" : "no-hide-descendants"}
                pointerEvents={here ? "auto" : "none"}
                style={[
                  s.slide,
                  // Until its width is known only the slide in view stands there.
                  { opacity: width === 0 && !here ? 0 : 1 },
                  count === 1 ? null : { transform: [{ translateX }] },
                ]}
              >
                {slide(index, here)}
              </Animated.View>
            );
          })}
        </View>
      </View>
      {showDots(count) ? <Dots count={count} at={at} go={go} /> : null}
    </View>
  );
}

const s = StyleSheet.create({
  slider: { gap: 2 },
  frame: {
    overflow: "hidden",
    marginHorizontal: -PAGE,
    paddingHorizontal: PAGE,
    marginVertical: -SHADE,
    paddingVertical: SHADE,
  },
  row: { flexDirection: "row", gap: BETWEEN },
  slide: { width: "100%", flexShrink: 0 },
  dots: { flexDirection: "row", justifyContent: "center" },
  dotRoom: { width: 24, height: 28, alignItems: "center", justifyContent: "center" },
  // As much wider as its dot, so the air between two dots stays the same.
  hereRoom: { width: 36 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: c.rule },
  here: { width: 20, backgroundColor: c.pine },
});
