import { EXPEDITION as c } from "@questify/shared";
import type { Ref } from "react";
import { Animated, PixelRatio, StyleSheet, View } from "react-native";
import { Directed } from "#src/i18n/Directed.tsx";
import { beat } from "#src/motion/timing.ts";
import { useGlide } from "#src/onboarding/use-glide.ts";
import { Drawing } from "#src/story/Drawing.tsx";
import { UNITS } from "#src/story/finish-view.ts";
import type { Lies } from "#src/story/night-stage.ts";
import type { Drawn } from "#src/story/picture.ts";

/** How many pixels across the picture is that a person posts. */
const ACROSS = 1080;

/**
 * The picture to post, in the place where the camera has just framed the painting: it only gains its words there. `card`
 * is what a phone captures. It is laid out at the very number of pixels the picture has, and made small on the screen by
 * the box around it, so what is posted is sharp on every phone.
 */
export function PostedPicture({
  parts,
  lies,
  corner,
  shown,
  said,
  head,
  card,
}: Readonly<{
  parts: readonly Drawn[];
  lies: Lies;
  corner: number;
  shown: boolean;
  /** All that is on it, in one line, for a screen reader. */
  said: string;
  head: Ref<View>;
  card: Ref<View>;
}>) {
  const opacity = useGlide(shown ? 1 : 0, shown ? beat.arrive : beat.wait, 0);
  const width = ACROSS / PixelRatio.get();
  const unit = width / UNITS.width;
  const small = lies.width / width;
  const box = { start: lies.x, top: lies.y, width: lies.width, height: lies.height };
  return (
    <Animated.View pointerEvents="none" style={[s.box, box, { opacity }]}>
      <Directed
        ref={head}
        direction="ltr"
        tabIndex={-1}
        accessible={shown}
        accessibilityRole="image"
        accessibilityLabel={said}
        aria-hidden={!shown}
        style={[s.fill, { borderRadius: corner }]}
      >
        <View
          ref={card}
          collapsable={false}
          style={[
            s.card,
            { width, height: UNITS.height * unit },
            { transformOrigin: "top left", transform: [{ scale: small }] },
          ]}
        >
          <Drawing parts={parts} unit={unit} />
        </View>
        <View style={[s.edge, { borderRadius: corner }]} />
      </Directed>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  box: { position: "absolute" },
  fill: { flex: 1, overflow: "hidden" },
  card: { position: "absolute", top: 0, left: 0 },
  edge: { ...StyleSheet.absoluteFill, borderWidth: 1, borderColor: `${c.edge}99` },
});
