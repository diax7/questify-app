import { EXPEDITION as c } from "@questify/shared";
import { Animated, Image, StyleSheet, View, type ViewStyle } from "react-native";
import { ART } from "#src/art/registry.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { usePlace } from "#src/trail/Scene.tsx";
import { SPANS, during, stoneSpan, type Playing } from "#src/trail/trail-moment.ts";
import type { Box, Stone } from "#src/trail/trail-path.ts";

const [WIDE, HIGH] = [15, 10];
const boxOf = ({ x, y }: Stone): Box => ({
  x: x - WIDE / 2,
  y: y - HIGH / 2,
  width: WIDE,
  height: HIGH,
});

/** How far the light of a road reaches beyond its outer stones. */
const [ASIDE, ABOVE] = [58, 48];

/** The light on the ground around the lit part of a road: one soft picture for all of its stones. */
function Glow({ stones, playing }: Readonly<{ stones: readonly Stone[]; playing?: Playing }>) {
  const place = usePlace();
  const [xs, ys] = [stones.map((stone) => stone.x), stones.map((stone) => stone.y)];
  const [left, top] = [Math.min(...xs) - ASIDE, Math.min(...ys) - ABOVE];
  const box = {
    x: left,
    y: top,
    width: Math.max(...xs) + ASIDE - left,
    height: Math.max(...ys) + ABOVE - top,
  };
  const shown = playing === undefined ? 1 : during(playing.clock, SPANS.road, [0, 1]);
  return (
    <Animated.View style={[place(box), { opacity: shown }]}>
      <Image
        source={ART["light-road"]}
        fadeDuration={0}
        resizeMode="stretch"
        style={s.glow}
        accessible={false}
        importantForAccessibility="no"
      />
    </Animated.View>
  );
}

/** One stone, dark until the light reaches it. */
function LightStone({
  stone,
  style,
  playing,
}: Readonly<{ stone: Stone; style: ViewStyle[]; playing: Playing | undefined }>) {
  if (playing === undefined) return <View style={[...style, stone.lit ? s.lit : s.dark]} />;
  const opacity = during(playing.clock, stoneSpan(stone.step, playing.steps), [0, 1]);
  return (
    <>
      <View style={[...style, s.dark]} />
      <Animated.View style={[...style, s.lit, { opacity }]} />
    </>
  );
}

/**
 * The part of the road that lies in one row. `playing` is the road that catches light now; its stones follow one another
 * on the clock, all others lie still.
 */
export function Stones({
  stones,
  playing,
}: Readonly<{ stones: readonly Stone[]; playing: Playing | undefined }>) {
  const place = usePlace();
  const { rtl } = useI18n();
  const moving = playing === undefined ? [] : stones.filter((stone) => stone.from === playing.id);
  const still = stones.filter((stone) => stone.lit && !moving.includes(stone));
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {still.length === 0 ? null : <Glow stones={still} />}
      {playing === undefined || moving.length === 0 ? null : (
        <Glow stones={moving} playing={playing} />
      )}
      {stones.map((stone) => (
        <LightStone
          key={`${stone.from}/${stone.step}`}
          stone={stone}
          style={[
            s.stone,
            place(boxOf(stone)),
            { transform: [{ rotate: `${rtl ? -stone.turn : stone.turn}deg` }] },
          ]}
          playing={moving.includes(stone) ? playing : undefined}
        />
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  glow: { width: "100%", height: "100%" },
  stone: { borderRadius: HIGH / 2 },
  lit: { backgroundColor: c.gold },
  dark: { backgroundColor: "#7A5A36" },
});
