import type { Ref } from "react";
import { View, type ViewProps } from "react-native";

export type Direction = "ltr" | "rtl";

/**
 * A box that gives everything inside it one direction. The app sets the language's direction once, at its root
 * (`LanguageRoot`). Use this box for what must not follow the language: a scene, a board, a map, a code. Inside it, and
 * only there, plain `left` and `right` are the real sides, on a phone and in the browser; elsewhere a phone swaps them
 * in Arabic and the browser does not. The box itself stands in the page, so it is placed with `start` and `end`.
 *
 * A phone takes the direction from the style. The browser lays rows out by the style as well, but finds the sides of
 * `start` and `end` only from a `dir` above them. No other file writes a direction (`sides.test.ts`).
 */
export function Directed({
  direction,
  style,
  ...rest
}: ViewProps & Readonly<{ direction: Direction; ref?: Ref<View> }>) {
  const browser = { dir: direction };
  return <View {...rest} {...browser} style={[style, { direction }]} />;
}
