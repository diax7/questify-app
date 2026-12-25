import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c } from "@questify/shared";
import { useRef, type ReactNode } from "react";
import { Animated, Pressable, StyleSheet } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { OnTone } from "#src/components/Tone.tsx";
import { nativeDriver } from "#src/motion/timing.ts";
import { usePresence } from "#src/motion/use-presence.ts";

type Way = Readonly<{
  /** What it leads to: its picture and its word. */
  art: ReactNode;
  word: string;
  /** What a screen reader says where the word alone is not enough; it begins with the word. */
  said?: string | undefined;
  /** On which side of the screen that is. */
  away: "up" | "down";
}>;

/**
 * The way back to one's own place on a long road, over its lower end, or `docked` at the start of the box it is placed in.
 * It is there only while that place is not on the screen (`way` is null as long as it is), and shows what it last showed
 * while it leaves.
 */
export function BackPill({
  way,
  docked = false,
  onPress,
}: Readonly<{ way: Way | null; docked?: boolean; onPress: () => void }>) {
  const { drawn, value } = usePresence(way !== null, { native: nativeDriver });
  const last = useRef(way);
  if (way !== null) last.current = way;
  const shown = last.current;
  if (!drawn || shown === null) return null;
  const rise = value.interpolate({ inputRange: [0, 1], outputRange: [18, 0] });
  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        docked ? s.docked : s.place,
        { opacity: value, transform: docked ? [] : [{ translateY: rise }] },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={shown.said}
        onPress={onPress}
        style={({ pressed }) => [s.pill, pressed && s.pressed]}
      >
        {shown.art}
        <OnTone tone="paper">
          <AppText variant="label" numberOfLines={1} maxFontSizeMultiplier={1.4} style={s.word}>
            {shown.word}
          </AppText>
        </OnTone>
        <Ionicons
          name={shown.away === "up" ? "arrow-up" : "arrow-down"}
          size={18}
          color={c.pine}
          aria-hidden
        />
      </Pressable>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  /** Clear of the Scan button, which rises from the bar. */
  place: { position: "absolute", bottom: 26, start: 0, end: 0, alignItems: "center" },
  docked: { ...StyleSheet.absoluteFill, alignItems: "flex-start", justifyContent: "center" },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 48,
    paddingStart: 8,
    paddingEnd: 16,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: c.gold,
    backgroundColor: c.ivory,
    boxShadow: "0 6px 16px #1A0F0580",
  },
  pressed: { transform: [{ scale: 0.97 }] },
  word: { fontSize: 15, lineHeight: 22 },
});
