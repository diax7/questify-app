import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c } from "@questify/shared";
import { Pressable, StyleSheet } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import type { LineIcon } from "#src/components/Row.tsx";
import { sounds } from "#src/platform/sound.ts";

/** A small control that says in a word what it does: a line icon and its name, as high as a finger needs. */
export function Pill({
  icon,
  size = 18,
  label,
  selected,
  raised = false,
  onPress,
}: Readonly<{
  icon: LineIcon;
  /** How large its icon is. */
  size?: number;
  label: string;
  /** For one that stays on. */
  selected?: boolean;
  /** It lies over a picture. */
  raised?: boolean;
  /** Undefined while a call runs. */
  onPress: (() => void) | undefined;
}>) {
  const disabled = onPress === undefined;
  const ink = selected === true ? c.cream : c.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled, ...(selected === undefined ? {} : { selected }) }}
      disabled={disabled}
      hitSlop={4}
      onPress={() => {
        sounds.cue("tap");
        onPress?.();
      }}
      style={({ pressed }) => [
        s.pill,
        raised && s.raised,
        selected === true && s.on,
        disabled && s.off,
        pressed && s.pressed,
      ]}
    >
      <Ionicons name={icon} size={size} color={ink} aria-hidden />
      <AppText variant="label" maxFontSizeMultiplier={1.4} style={[s.word, { color: ink }]}>
        {label}
      </AppText>
    </Pressable>
  );
}

const s = StyleSheet.create({
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    minHeight: 44,
    paddingStart: 13,
    paddingEnd: 16,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: c.rule,
    backgroundColor: c.ivory,
  },
  raised: { boxShadow: "0 3px 9px #3A241033" },
  on: { backgroundColor: c.pine, borderColor: c.gold },
  off: { opacity: 0.45 },
  pressed: { transform: [{ scale: 0.97 }] },
  word: { fontSize: 15, lineHeight: 22 },
});
