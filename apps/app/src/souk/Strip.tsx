import { memo } from "react";
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { ART } from "#src/art/registry.ts";

/** Width over height of each painted strip. */
const SHAPES = {
  "souk-awning": 6,
  "souk-shelf": 10,
  "valance-featured": 20 / 3,
  "valance-merch": 20 / 3,
  "valance-food": 20 / 3,
  "valance-experiences": 20 / 3,
} as const;
/** So many flaps hang from one piece of the roof's edge, in two colours by turns. */
const FLAPS = 8;

/** How wide a piece is so that only whole flaps hang there, with the same colour at both ends: an odd number of them. */
function wholePiece(width: number, piece: number): number {
  const half = Math.max(0, Math.round((width / (piece / FLAPS) - 1) / 2));
  return (width / (half * 2 + 1)) * FLAPS;
}

/** A strip that was painted to join itself at its sides, laid over any width: the edge of the roof, a board, a valance. */
export const Strip = memo(function Strip({
  art,
  width,
  height,
  push = 0,
  whole = false,
  style,
}: Readonly<{
  art: keyof typeof SHAPES;
  width: number;
  height: number;
  /** Where the first piece starts, zero or less. */
  push?: number;
  /** The edge of a roof that ends here: no flap is cut. */
  whole?: boolean;
  style?: StyleProp<ViewStyle>;
}>) {
  const drawn = height * SHAPES[art];
  const piece = whole && width > 0 ? wholePiece(width, drawn) : drawn;
  return (
    <View pointerEvents="none" style={[s.strip, { width, height }, style]}>
      {Array.from({ length: Math.ceil((width - push) / piece) }, (_, at) => (
        <Image
          key={at}
          accessible={false}
          importantForAccessibility="no"
          source={ART[art]}
          resizeMode="stretch"
          style={[s.piece, { width: piece, height, start: push + at * piece }]}
        />
      ))}
    </View>
  );
});

const s = StyleSheet.create({
  strip: { overflow: "hidden" },
  piece: { position: "absolute", top: 0 },
});
