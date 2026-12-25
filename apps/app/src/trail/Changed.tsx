import { Animated, StyleSheet } from "react-native";
import { Art } from "#src/art/Art.tsx";
import type { ArtName } from "#src/art/registry.ts";
import { brought, during, type Playing, type Span } from "#src/trail/trail-moment.ts";

/**
 * A thing on the road that a finished quest changes: a lamp, a flag, the gate. In the moment its new picture comes over
 * the old one. `leaves`: the two have different outlines, so the old one goes meanwhile. It fills the box it stands in.
 */
export function Changed({
  from,
  to,
  done,
  playing,
  span,
  leaves = false,
  ...picture
}: Readonly<{
  from: ArtName;
  to: ArtName;
  /** It has changed, or changes now. */
  done: boolean;
  playing: Playing | undefined;
  span: Span;
  leaves?: boolean;
  size: number;
  aspect: number;
}>) {
  const moving = done ? playing : undefined;
  const leaving = leaves ? moving : undefined;
  const left = leaving === undefined ? 1 : during(leaving.clock, span, [1, 0]);
  return (
    <>
      {done && moving === undefined ? null : (
        <Animated.View style={{ opacity: left }}>
          <Art name={from} {...picture} />
        </Animated.View>
      )}
      {done ? (
        <Animated.View
          style={[StyleSheet.absoluteFill, { opacity: brought(moving, span, [0, 1]) }]}
        >
          <Art name={to} {...picture} />
        </Animated.View>
      ) : null}
    </>
  );
}
