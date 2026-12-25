import { EXPEDITION as c } from "@questify/shared";
import type { ReactNode } from "react";
import { Image, StyleSheet, View, type ViewStyle } from "react-native";
import { ART } from "#src/art/registry.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Art, type Relic } from "#src/components/ExpeditionArt.tsx";
import { OnTone } from "#src/components/Tone.tsx";

/** Unobtrusive surfaces. Dark panels keep light text readable over all event accents. */
type Texture = "paper" | "wood" | "dusk" | "court" | "bazaar";
export function TextureLayer({ name, opacity = 1 }: { name: Texture; opacity?: number }) {
  const paper = name === "paper";
  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        { opacity, backgroundColor: paper ? c.paper : name === "wood" ? c.walnut : c.night },
      ]}
      pointerEvents="none"
    >
      <Image
        source={ART[paper ? "paper-page" : "paper-polish"]}
        resizeMode="stretch"
        style={styles.fill}
        accessible={false}
        importantForAccessibility="no"
      />
    </View>
  );
}
export function WorldBackdrop() {
  return <TextureLayer name="paper" />;
}
export function Ribbon({ children }: { children: ReactNode }) {
  return (
    <View style={styles.ribbon}>
      <AppText variant="label" style={styles.light}>
        {children}
      </AppText>
    </View>
  );
}
export function Panel({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return (
    <View style={[styles.panel, style]}>
      <OnTone tone="paper">{children}</OnTone>
    </View>
  );
}
export function Sign({ title, icon }: { title: string; icon?: Relic }) {
  return (
    <View style={styles.sign}>
      {icon ? <Art name={icon} size={34} /> : null}
      <AppText accessibilityRole="header" variant="display" style={styles.heading}>
        {title}
      </AppText>
    </View>
  );
}
const styles = StyleSheet.create({
  fill: { width: "100%", height: "100%" },
  ribbon: {
    alignSelf: "flex-start",
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: c.pine,
  },
  light: { color: c.cream },
  panel: {
    padding: 20,
    borderRadius: 21,
    borderColor: c.rule,
    backgroundColor: c.ivory,
    borderWidth: 1,
    gap: 12,
    boxShadow: "0 6px 21px #81572017",
  },
  sign: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 3 },
  heading: { flexShrink: 1, letterSpacing: -0.35 },
});
