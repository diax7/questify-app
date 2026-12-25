import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c } from "@questify/shared";
import { Pressable, StyleSheet, View } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { OnTone } from "#src/components/Tone.tsx";
import { sounds } from "#src/platform/sound.ts";

export type ReasonChoice = Readonly<{ id: string; label: string }>;

/** One reason. Chosen it is filled and carries a check; its words stay where they are. */
function Reason({
  label,
  chosen,
  onPress,
}: Readonly<{ label: string; chosen: boolean; onPress: () => void }>) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: chosen }}
      aria-checked={chosen}
      onPress={() => {
        sounds.cue("tap");
        onPress();
      }}
      style={({ pressed }) => [s.reason, chosen && s.chosen, pressed && s.pressed]}
    >
      <OnTone tone={chosen ? "night" : "paper"}>
        <AppText variant="label" style={s.words}>
          {label}
        </AppText>
        {chosen ? (
          <Ionicons name="checkmark" size={16} color={c.cream} style={s.check} aria-hidden />
        ) : null}
      </OnTone>
    </Pressable>
  );
}

/** A few reasons to choose one from, two beside each other in either language, each large enough for a thumb. */
export function Reasons({
  label,
  choices,
  chosen,
  onChoose,
}: Readonly<{
  label: string;
  choices: readonly ReasonChoice[];
  chosen: string | null;
  onChoose: (id: string) => void;
}>) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={s.reasons}>
      {choices.map(({ id, label: words }) => (
        <Reason key={id} label={words} chosen={id === chosen} onPress={() => onChoose(id)} />
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  reasons: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  // Two in a row: a third has no room beside them, and the last one of an odd number is as wide as both.
  reason: {
    flexBasis: "45%",
    flexGrow: 1,
    minHeight: 56,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
    paddingHorizontal: 22,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: c.edge,
    backgroundColor: c.ivory,
  },
  chosen: { borderColor: c.pine, backgroundColor: c.pine },
  pressed: { opacity: 0.8 },
  words: { fontSize: 16, lineHeight: 24, textAlign: "center" },
  check: { position: "absolute", top: 5, end: 6 },
});
