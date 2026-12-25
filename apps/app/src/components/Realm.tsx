import { EXPEDITION as c } from "@questify/shared";
import { Image, StyleSheet, View } from "react-native";
import { ART } from "#src/art/registry.ts";

/** What a page, a sheet or a moment lies on: the paper of the journal, or the night with its fine grain. */
export function TextureLayer({
  name,
  opacity = 1,
}: Readonly<{ name: "paper" | "dusk"; opacity?: number }>) {
  const paper = name === "paper";
  return (
    <View
      style={[StyleSheet.absoluteFill, { opacity, backgroundColor: paper ? c.paper : c.night }]}
      pointerEvents="none"
    >
      <Image
        source={ART[paper ? "paper-page" : "paper-polish"]}
        resizeMode="stretch"
        style={s.fill}
        accessible={false}
        importantForAccessibility="no"
      />
    </View>
  );
}

const s = StyleSheet.create({ fill: { width: "100%", height: "100%" } });
