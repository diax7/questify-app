import { EXPEDITION as c } from "@questify/shared";
import { Animated, StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { usePlace } from "#src/trail/Scene.tsx";
import { SPANS, type Playing } from "#src/trail/trail-moment.ts";

const SIZE = 104;

/** The light on its way from the lamp that has just caught fire to the next stop, over the stones it lights. */
export function Spark({ playing }: Readonly<{ playing: Playing }>) {
  const place = usePlace();
  const { rtl } = useI18n();
  const { clock, run } = playing;
  const along = (values: readonly number[]) =>
    clock.interpolate({
      inputRange: [...run.times],
      outputRange: [...values],
      extrapolate: "clamp",
    });
  const [from, to] = SPANS.road;
  const [, gone] = SPANS.next;
  const opacity = clock.interpolate({
    inputRange: [from, from + 90, to, gone],
    outputRange: [0, 1, 1, 0],
    extrapolate: "clamp",
  });
  const transform = [
    { translateX: along(run.x.map((x) => (rtl ? -x : x))) },
    { translateY: along(run.y) },
  ];
  return (
    <Animated.View
      pointerEvents="none"
      aria-hidden
      style={[
        place({ x: -SIZE / 2, y: -SIZE / 2, width: SIZE, height: SIZE }),
        s.spark,
        { opacity, transform },
      ]}
    >
      <View style={StyleSheet.absoluteFill}>
        <Art name="light-lantern" size={SIZE} />
      </View>
      <View style={s.flame} />
    </Animated.View>
  );
}

const s = StyleSheet.create({
  spark: { alignItems: "center", justifyContent: "center" },
  flame: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: c.gleam,
    boxShadow: "0 0 10px 3px #FFE9B0B0",
  },
});
