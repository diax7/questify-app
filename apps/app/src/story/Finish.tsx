import { useMemo, type ReactNode } from "react";
import { Animated, StyleSheet } from "react-native";
import { Painted } from "#src/art/Painted.tsx";
import { Directed } from "#src/i18n/Directed.tsx";
import { SKY, type View } from "#src/story/finish-view.ts";
import type { NightStage } from "#src/story/night-stage.ts";

/** A line with one point or with none has nothing to move along. */
const along = (at: Animated.Value, from: number, values: readonly number[]) =>
  at.interpolate({
    inputRange: values.map((_, index) => from + index),
    outputRange: [...values],
    extrapolate: "clamp",
  });

/**
 * The painted night of the end, and one camera over it (ADR-844): the lit gate, the town, and a sky full of lanterns.
 * `views` are the places the camera has been given, and `at` says between which of them it is: 0 is the second one, so a
 * scene can begin with a movement. What is put inside lies on the painting, in its own points, and moves with it.
 * Decorative.
 */
export function Finish({
  stage: { frame, box, corner },
  views,
  at,
  whole = false,
  children,
}: Readonly<{
  stage: NightStage;
  views: readonly View[];
  at: Animated.Value;
  /** The camera shows all of it, as a picture with round corners. Else a light goes on over its edge, into the sky. */
  whole?: boolean;
  children?: ReactNode;
}>) {
  const move = useMemo(
    () => [
      {
        translateX: along(
          at,
          -1,
          views.map(({ x }) => x),
        ),
      },
      {
        translateY: along(
          at,
          -1,
          views.map(({ y }) => y),
        ),
      },
      {
        scale: along(
          at,
          -1,
          views.map(({ scale }) => scale),
        ),
      },
    ],
    [at, views],
  );
  return (
    <Directed
      direction="ltr"
      pointerEvents="none"
      aria-hidden
      style={[
        s.frame,
        { start: frame.x, top: frame.y, width: frame.width, height: frame.height },
        frame.framed && s.framed,
      ]}
    >
      <Animated.View
        style={[
          s.painting,
          box,
          {
            left: (frame.width - box.width) / 2,
            top: (frame.height - box.height) / 2,
            transform: move,
          },
          whole && [s.whole, { borderRadius: corner }],
        ]}
      >
        <Painted name="finish-night" style={box} />
        {children}
      </Animated.View>
    </Directed>
  );
}

const s = StyleSheet.create({
  frame: { position: "absolute", overflow: "hidden", backgroundColor: SKY },
  framed: { borderRadius: 28 },
  painting: { position: "absolute" },
  whole: { overflow: "hidden" },
});
