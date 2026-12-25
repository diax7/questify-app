import { EXPEDITION as c } from "@questify/shared";
import { Children, type ReactNode } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { TextureLayer } from "#src/components/Realm.tsx";
import { OnTone } from "#src/components/Tone.tsx";
import { WIDE_FROM } from "#src/event/stage.ts";

/** How many stamps stand beside each other. */
export const useColumns = (): number => (useWindowDimensions().width < WIDE_FROM ? 2 : 3);

const CORNERS = [
  { top: -1, start: -1 },
  { top: -1, end: -1 },
  { bottom: -1, start: -1 },
  { bottom: -1, end: -1 },
] as const;

/** Bent brass at a corner of the cover, held by one pin. */
const Corner = ({ place }: Readonly<{ place: (typeof CORNERS)[number] }>) => (
  <View style={[s.corner, place]}>
    <View style={s.pin} />
  </View>
);

/**
 * The open passport: a page in its green leather cover, stitched and with brass corners, as in the picture that stands for it
 * everywhere (`quest-passport`). `children` are the places on the page, one after the other.
 */
export function Book({ children, foot }: Readonly<{ children: ReactNode; foot?: ReactNode }>) {
  const share = `${100 / useColumns()}%` as const;
  return (
    <View style={s.cover}>
      <View pointerEvents="none" style={s.stitches} />
      {CORNERS.map((place) => (
        <Corner key={JSON.stringify(place)} place={place} />
      ))}
      <View style={s.page}>
        <TextureLayer name="paper" opacity={0.7} />
        <View pointerEvents="none" style={s.frame} />
        <OnTone tone="paper">
          <View style={s.places}>
            {Children.map(children, (place) => (
              <View style={[s.place, { width: share }]}>{place}</View>
            ))}
          </View>
          {foot === undefined ? null : <View style={s.foot}>{foot}</View>}
        </OnTone>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  cover: {
    padding: 13,
    borderRadius: 24,
    backgroundColor: c.pine,
    boxShadow: "inset 0 1px 0 #FFFFFF26, inset 0 -3px 6px #06231C80, 0 10px 26px #3A24102E",
  },
  stitches: {
    position: "absolute",
    top: 5,
    bottom: 5,
    start: 5,
    end: 5,
    borderRadius: 19,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: "#E8BC7099",
  },
  corner: {
    position: "absolute",
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#D9A146",
    boxShadow: "inset 0 1px 0 #FFE7AECC, inset 0 -2px 3px #7A4E1A80, 0 2px 4px #06231C66",
  },
  pin: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#7A4E1A" },
  page: {
    borderRadius: 14,
    overflow: "hidden",
    backgroundColor: c.paper,
    paddingHorizontal: 10,
    paddingTop: 22,
    paddingBottom: 18,
  },
  frame: {
    position: "absolute",
    top: 7,
    bottom: 7,
    start: 7,
    end: 7,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: "#C49A5C66",
  },
  places: { flexDirection: "row", flexWrap: "wrap", rowGap: 11 },
  place: { alignItems: "center", paddingHorizontal: 5 },
  foot: { alignItems: "center", gap: 12, paddingTop: 18, paddingHorizontal: 8, paddingBottom: 6 },
});
