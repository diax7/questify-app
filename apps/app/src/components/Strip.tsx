import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c } from "@questify/shared";
import { StyleSheet, View } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import type { LineIcon } from "#src/components/Row.tsx";
import { useTone } from "#src/components/Tone.tsx";

/** `lost` and `back` speak about the connection, `practice` and `rehearsal` about what counts and what does not. */
export type StripTone = "lost" | "back" | "practice" | "rehearsal";

const LOOK: Readonly<Record<StripTone, Readonly<{ icon: LineIcon; ink: string }>>> = {
  lost: { icon: "cloud-offline-outline", ink: c.cream },
  // No check mark: that is the server's yes to something a player did.
  back: { icon: "cloud-outline", ink: c.cream },
  practice: { icon: "school-outline", ink: c.ink },
  rehearsal: { icon: "construct-outline", ink: c.ink },
};

/** One line about the whole screen, in the one place for it: directly under the header. The words carry the meaning. */
export function Strip({ tone, label }: Readonly<{ tone: StripTone; label: string }>) {
  const { icon, ink } = LOOK[tone];
  const night = useTone() === "night";
  return (
    <View style={[s.strip, s[tone], night && s.lit]}>
      <Ionicons name={icon} size={18} color={ink} aria-hidden />
      <AppText variant="label" style={[s.words, { color: ink }]}>
        {label}
      </AppText>
    </View>
  );
}

const s = StyleSheet.create({
  strip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 38,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 13,
    borderWidth: 1,
  },
  words: { flexShrink: 1, fontSize: 14, lineHeight: 20, textAlign: "center" },
  lost: { backgroundColor: c.ink, borderColor: c.ink },
  back: { backgroundColor: c.pine, borderColor: c.pine },
  // The station's orange, as a border: never the colour alone.
  practice: { backgroundColor: c.cream, borderColor: "#C25E00", borderWidth: 2 },
  rehearsal: { backgroundColor: c.cream, borderColor: c.edge, borderWidth: 2 },
  // Dark on dark would lose its shape.
  lit: { borderColor: c.edge },
});
