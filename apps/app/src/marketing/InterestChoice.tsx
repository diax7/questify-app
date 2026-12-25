import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c } from "@questify/shared";
import { Pressable, StyleSheet } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { CHIP, type InterestChoiceProps } from "#src/marketing/interest-choice.ts";
import { sounds } from "#src/platform/sound.ts";

/** One tappable choice. The chosen ones carry a check mark as well as a colour, so the state is never colour alone. */
export function Choice({ label, chosen, disabled, onPress }: InterestChoiceProps) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: chosen, disabled }}
      disabled={disabled}
      onPress={() => {
        sounds.cue("tap");
        onPress();
      }}
      style={({ pressed }) => [
        s.choice,
        chosen && s.chosen,
        disabled && !chosen && s.disabled,
        pressed && s.pressed,
      ]}
    >
      {chosen ? <Ionicons name="checkmark" size={18} color={c.pine} aria-hidden /> : null}
      <AppText variant="label" style={s.label}>
        {label}
      </AppText>
    </Pressable>
  );
}

const s = StyleSheet.create({
  choice: {
    flexDirection: "row",
    alignItems: "center",
    gap: CHIP.gap,
    flexGrow: 1,
    minHeight: CHIP.height,
    paddingHorizontal: CHIP.sides,
    borderRadius: CHIP.radius,
    borderWidth: CHIP.line,
    borderColor: c.rule,
    backgroundColor: c.ivory,
  },
  chosen: { borderColor: c.pine, backgroundColor: CHIP.chosen },
  disabled: { opacity: CHIP.resting },
  pressed: { transform: [{ scale: 0.97 }] },
  label: { flexShrink: 1, fontSize: 15, lineHeight: 24 },
});
