import { EXPEDITION as c } from "@questify/shared";
import type { ReactNode } from "react";
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { ART } from "#src/art/registry.ts";
import { OnTone } from "#src/components/Tone.tsx";

/**
 * A piece of a ticket: heavy green card while the prize waits at the desk, folded cream paper once the ticket is used, so
 * the one can never be taken for the other.
 */
export function Paper({
  used = false,
  covered = false,
  style,
  children,
}: Readonly<{
  used?: boolean;
  /** Another piece lies over it: it is there for its place only, and is not read aloud. */
  covered?: boolean;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}>) {
  return (
    <View aria-hidden={covered} style={[s.piece, used ? s.used : s.valid, style]}>
      <Image
        accessible={false}
        importantForAccessibility="no"
        source={ART[used ? "pass-used" : "pass-night"]}
        resizeMode="cover"
        style={s.paper}
      />
      <OnTone tone={used ? "paper" : "night"}>{children}</OnTone>
    </View>
  );
}

/** The line of holes a ticket is torn along: between its two pieces, or at the edge of the one that is left. */
export function Perforation({
  along,
  torn = false,
  holes = along === "down" ? 9 : 24,
}: Readonly<{
  /** The way the holes run: down between pieces beside each other, or across between one above the other. */
  along: "down" | "across";
  torn?: boolean;
  holes?: number;
}>) {
  const down = along === "down";
  return (
    <View
      pointerEvents="none"
      style={[
        s.holes,
        down ? s.down : s.across,
        down ? (torn ? s.end : s.start) : torn ? s.bottom : s.top,
      ]}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      {Array.from({ length: holes }, (_, hole) => (
        <View key={hole} style={[s.hole, torn && s.bite]} />
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  piece: { overflow: "hidden", borderWidth: 1 },
  valid: { backgroundColor: c.night, borderColor: "#E8BC70B3" },
  used: { backgroundColor: c.cream, borderColor: c.rule },
  paper: { ...StyleSheet.absoluteFill, width: "100%", height: "100%" },
  holes: { position: "absolute", zIndex: 1, justifyContent: "space-between" },
  down: { flexDirection: "column", top: 13, bottom: 13 },
  across: { flexDirection: "row", start: 16, end: 16 },
  start: { start: -2 },
  end: { end: -2 },
  top: { top: -2 },
  bottom: { bottom: -2 },
  hole: { width: 4, height: 4, borderRadius: 2, backgroundColor: "#0B1F18" },
  bite: { backgroundColor: "#B4935C" },
});
