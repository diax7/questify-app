import { EXPEDITION as c } from "@questify/shared";
import type { ReactNode } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { useTone } from "#src/components/Tone.tsx";
import { NAME_ROOM } from "#src/event/town-name.ts";
import { LINES, roadName, type Road } from "#src/home/road.ts";
import { Enter } from "#src/motion/Enter.tsx";

/** What stands in the sky over the gate: a name, or what there is to do, with its facts under it. */
export function SkyWords({
  road,
  title,
  children,
}: Readonly<{ road: Road; title: string; children?: ReactNode }>) {
  const night = useTone() === "night";
  const type = roadName(title, road, useWindowDimensions().fontScale);
  return (
    <View style={[s.sky, { paddingTop: road.words, minHeight: road.card }]}>
      <Enter index={1} style={s.words}>
        <AppText
          accessibilityRole="header"
          variant="display"
          numberOfLines={LINES}
          maxFontSizeMultiplier={NAME_ROOM}
          style={[s.name, type, { maxWidth: road.room }, night ? s.shade : null]}
        >
          {title}
        </AppText>
        {children === undefined ? null : <View style={s.facts}>{children}</View>}
      </Enter>
    </View>
  );
}

const s = StyleSheet.create({
  sky: { alignItems: "center", paddingBottom: 12 },
  words: { alignItems: "center", gap: 5 },
  name: { textAlign: "center" },
  // Over a painting: a little of the night behind each letter.
  shade: {
    color: c.cream,
    textShadowColor: "#1B0F05C0",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 8,
  },
  facts: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 6 },
});
