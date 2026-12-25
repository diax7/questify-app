import { EXPEDITION as c } from "@questify/shared";
import { StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import type { ArtName } from "#src/art/registry.ts";
import { AppText } from "#src/components/AppText.tsx";
import { OnTone } from "#src/components/Tone.tsx";

/**
 * One calm sentence with its picture, about something nobody here can change now: play is paused, a quest is locked. What
 * went wrong is a `Problem`. `alert` is for one that arrives while a person is at something, so a screen reader says it.
 */
export function Note({
  art,
  text,
  alert = false,
}: Readonly<{ art: ArtName; text: string; alert?: boolean }>) {
  return (
    <View style={s.note} accessibilityRole={alert ? "alert" : undefined}>
      <OnTone tone="paper">
        <Art name={art} size={26} />
        <AppText style={s.text}>{text}</AppText>
      </OnTone>
    </View>
  );
}

const s = StyleSheet.create({
  note: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: c.gold,
    backgroundColor: c.cream,
  },
  text: { flex: 1 },
});
