import { EXPEDITION as c } from "@questify/shared";
import { Pressable, StyleSheet } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { sounds } from "#src/platform/sound.ts";

/**
 * The other way to do it, under a camera: by hand, by name, by typing the code. An outline on the dark, so it never
 * outshines the picture, nor the button that stands there when something is wrong.
 */
export function OtherWay({
  label,
  onPress,
  disabled = false,
}: Readonly<{ label: string; onPress: () => void; disabled?: boolean }>) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        sounds.cue("tap");
        onPress();
      }}
      style={({ pressed }) => [s.outline, pressed && s.pressed, disabled && s.off]}
    >
      <AppText variant="label" style={s.words}>
        {label}
      </AppText>
    </Pressable>
  );
}

const s = StyleSheet.create({
  outline: {
    minHeight: 56,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 11,
    paddingHorizontal: 18,
    borderWidth: 2,
    borderRadius: 16,
    borderColor: c.sand,
  },
  pressed: { backgroundColor: "#FFF9EF24" },
  off: { opacity: 0.5 },
  words: { flexShrink: 1, fontSize: 18, lineHeight: 26, textAlign: "center" },
});
