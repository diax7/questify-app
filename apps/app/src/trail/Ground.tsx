import { memo } from "react";
import { Image, StyleSheet, View } from "react-native";
import { ART, type ArtName } from "#src/art/registry.ts";

/** Width over height of a picture of the ground, which joins itself at its upper and lower edge. */
const SHAPE = 9 / 16;

/** How high one piece of the ground is. */
export const pieceOf = (width: number): number => Math.max(1, width / SHAPE);

/**
 * The ground under a list by night: the sand of the road, or another picture. It lies in the list and moves with it, so the
 * two never slide apart; only the pieces around `near`, the one at the top of the screen, are there, however long it is.
 */
export const Ground = memo(function Ground({
  width,
  height,
  near,
  art = "sand-night",
}: Readonly<{ width: number; height: number; near: number; art?: ArtName }>) {
  const piece = pieceOf(width);
  const pieces = Math.ceil(height / piece);
  const first = Math.max(0, near - 1);
  const shown = Array.from({ length: 5 }, (_, index) => first + index).filter((at) => at < pieces);
  return (
    <View
      pointerEvents="none"
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[s.ground, { height }]}
    >
      {shown.map((at) => (
        <Image
          key={at}
          accessible={false}
          source={ART[art]}
          resizeMode="cover"
          style={[s.piece, { top: at * piece, height: piece + 1 }]}
        />
      ))}
    </View>
  );
});

const s = StyleSheet.create({
  ground: { position: "absolute", top: 0, start: 0, end: 0, overflow: "hidden" },
  piece: { position: "absolute", start: 0, width: "100%" },
});
