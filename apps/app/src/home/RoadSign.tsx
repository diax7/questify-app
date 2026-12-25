import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { useTone } from "#src/components/Tone.tsx";

/** How high a sign with one line is. */
export const SIGN = 40;

/** The name of a part on a sign of its own, readable over whatever of the painting lies behind it: dark by night, ivory by day. */
export function RoadSign({ title, children }: Readonly<{ title: string; children?: ReactNode }>) {
  const night = useTone() === "night";
  return (
    <View style={[s.sign, night ? s.night : s.day]}>
      <AppText variant="title" accessibilityRole="header" style={s.title}>
        {title}
      </AppText>
      {children}
    </View>
  );
}

const s = StyleSheet.create({
  sign: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    alignSelf: "flex-start",
    maxWidth: "100%",
    minHeight: SIGN,
    columnGap: 10,
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 16,
  },
  night: { backgroundColor: "#0B1A12D9" },
  day: { backgroundColor: "#FFF9EFF2", boxShadow: "0 2px 7px #3A241026" },
  title: { fontSize: 18, lineHeight: 28 },
});
