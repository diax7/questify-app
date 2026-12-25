import { Image, StyleSheet, View, useWindowDimensions } from "react-native";
import { questArt } from "#src/art/meaning.ts";
import { ART } from "#src/art/registry.ts";
import type { WantedPicture } from "#src/seal/use-award.ts";

const SMALL = 128;
/** A seal with more other wins than this makes room for them. */
const MANY = 2;

/**
 * How large a seal is on this phone. On a low one, and where it brings many other wins, the first of them still stand
 * above the way on.
 */
export function useSealSize(wins = 0): number {
  const { width, height } = useWindowDimensions();
  if (height < 700 || wins > MANY) return SMALL;
  return width >= 640 ? 200 : 172;
}

/**
 * Where a seal's page begins: with many other wins it stands beside the purse instead of under it, on a narrow phone low
 * enough to stay clear of it.
 */
export function useSealTop(wins: number): number | undefined {
  const { width } = useWindowDimensions();
  if (wins <= MANY) return undefined;
  return width < 360 ? 28 : 8;
}

/** The seal of one kind of quest, out of sight and in its size: loaded and decoded before its page needs it. */
export function SealPicture({ type, onReady }: WantedPicture) {
  const size = useSealSize();
  if (type === undefined) return null;
  return (
    <View key={type} aria-hidden pointerEvents="none" style={s.away}>
      <Image
        accessible={false}
        importantForAccessibility="no"
        fadeDuration={0}
        resizeMode="contain"
        source={ART[questArt(type).seal]}
        // Also when it cannot be had: then its page has to do without.
        onLoadEnd={() => onReady(type)}
        style={{ width: size, height: size }}
      />
    </View>
  );
}

const s = StyleSheet.create({ away: { position: "absolute", opacity: 0 } });
