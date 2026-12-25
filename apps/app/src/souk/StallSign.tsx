import { EXPEDITION as c } from "@questify/shared";
import { Image, StyleSheet, View } from "react-native";
import { ART, type ArtName } from "#src/art/registry.ts";
import { AppText } from "#src/components/AppText.tsx";
import { PAGE } from "#src/event/stage.ts";
import { useShelfName } from "#src/souk/ShelfFilter.tsx";
import { Strip } from "#src/souk/Strip.tsx";

/** What hangs over each kind of stall, so the lane is a market and not one long shelf. */
const VALANCES = {
  featured: "valance-featured",
  merch: "valance-merch",
  food: "valance-food",
  experiences: "valance-experiences",
} as const satisfies Readonly<Record<string, ArtName>>;

const valanceOf = (section: string) =>
  Object.hasOwn(VALANCES, section) ? VALANCES[section as keyof typeof VALANCES] : undefined;

/**
 * Where another stall of the lane begins: its painted valance from wall to wall, its name on a board in front of it, and
 * under it the light that falls on its first shelf. A kind a newer server adds has its name alone.
 */
export function StallSign({ section, width }: Readonly<{ section: string; width: number }>) {
  const nameOf = useShelfName();
  const valance = valanceOf(section);
  const name = (
    <AppText variant="title" accessibilityRole="header" style={s.name}>
      {nameOf(section)}
    </AppText>
  );
  if (valance === undefined) return <View style={s.plain}>{name}</View>;
  return (
    <View style={s.stall}>
      <Image
        accessible={false}
        importantForAccessibility="no"
        source={ART["souk-light"]}
        resizeMode="stretch"
        style={[s.light, { width }]}
      />
      <Strip art={valance} width={width} height={HANGS} style={s.valance} />
      <View style={s.beam} />
      <View style={s.sign}>{name}</View>
    </View>
  );
}

/** How far a valance hangs down, with what hangs from it, and how thick the beam is that holds it. */
const HANGS = 48;
const BEAM = 5;
/** How far down the light reaches: it is brightest at the hem of the cloth, and fades over the shelf. */
const LIGHT = 150;

const s = StyleSheet.create({
  name: { fontSize: 19, lineHeight: 29, color: c.cream },
  plain: { paddingHorizontal: PAGE, paddingTop: 4, paddingBottom: 8 },
  stall: { minHeight: BEAM + HANGS - 1, paddingTop: BEAM + 5 },
  beam: {
    position: "absolute",
    top: 0,
    start: 0,
    end: 0,
    height: BEAM,
    backgroundColor: "#7C4822",
    borderTopWidth: 1,
    borderColor: "#B9793D",
    boxShadow: "0 2px 5px #120803B3",
  },
  valance: { position: "absolute", top: BEAM - 1, start: 0 },
  light: { position: "absolute", top: BEAM, start: 0, height: LIGHT },
  sign: {
    alignSelf: "flex-start",
    marginStart: PAGE,
    paddingHorizontal: 12,
    // Both fonts stand a little high in their line.
    paddingTop: 4,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: "#A97C46",
    backgroundColor: "#24130A",
    boxShadow: "0 4px 9px #120803B3",
  },
});
