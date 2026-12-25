import type { ReactNode } from "react";
import { Animated, StyleSheet, View, useWindowDimensions } from "react-native";
import { ART } from "#src/art/registry.ts";
import { GROUND, HEAVEN } from "#src/home/Crossroads.tsx";
import { PAINTING } from "#src/home/road.ts";
import { usePan } from "#src/home/use-pan.ts";
import { Directed } from "#src/i18n/Directed.tsx";

/** The corners of the crossroads: the middle of the page in the painting, and how far down the page its sand begins. */
const CORNERS = {
  well: { x: 480, sand: 0.6 },
  pond: { x: 1919, sand: 0.6 },
  signpost: { x: 1130, sand: 0.88 },
  crossing: { x: 1130, sand: 0.6 },
} as const;
export type Corner = keyof typeof CORNERS;
/** Where the sand begins in the painting, and how much of its height a page shows. */
const SAND = 790;
const TALL = 1330;

/**
 * A quiet corner of the crossroads that Home stands at, as the `backdrop` of a page that belongs to it: the well for the
 * daily word, the pond for the daily challenge, the signpost for Questify's quests, low under their list, or the crossing
 * before it when there is no list. It is always night there, because these pages are played by the light of their
 * lanterns.
 */
export function NightPlace({ corner }: Readonly<{ corner: Corner }>) {
  const { width, height } = useWindowDimensions();
  const { x, sand } = CORNERS[corner];
  const scale = Math.max(height / TALL, width / PAINTING.width);
  const wide = PAINTING.width * scale;
  const left = Math.min(0, Math.max(width - wide, width / 2 - x * scale));
  const top = height * sand - SAND * scale;
  const pan = usePan(corner, { x: left, top });
  return (
    <Directed
      direction="ltr"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, s.box]}
    >
      <View style={s.heaven} />
      <Animated.Image
        source={ART["road-night"]}
        fadeDuration={0}
        style={{
          position: "absolute",
          left,
          top,
          width: wide,
          height: PAINTING.height * scale,
          transform: pan,
        }}
      />
    </Directed>
  );
}

/** What a page at a `NightPlace` says instead of its content: down on the sand, where nothing is painted behind words. */
export const OnSand = ({ children }: Readonly<{ children: ReactNode }>) => (
  <View style={s.sand}>
    <View>{children}</View>
  </View>
);

const s = StyleSheet.create({
  sand: { flexGrow: 1, justifyContent: "flex-end" },
  box: { overflow: "hidden", backgroundColor: GROUND.night },
  // The painting's sky goes on over its upper edge.
  heaven: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: "50%",
    backgroundColor: HEAVEN.night,
  },
});
