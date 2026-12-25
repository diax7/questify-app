import { memo, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import type { Size } from "#src/places/lens.ts";
import { Stud } from "#src/places/Stud.tsx";

/** The paper around the window of a map: its margin with the scale of an old map in it. */
export const MARGIN = 11;
const SCALE = 5;
/** About how long one cell of the scale is. */
const CELL = 15;

/** One side of the scale: light and dark cells in turn, dark at both ends. */
function Side({ along, down = false }: Readonly<{ along: number; down?: boolean }>) {
  const cells = Math.max(3, Math.round(along / CELL / 2) * 2 + 1);
  return (
    <View style={[s.side, down && s.down]}>
      {Array.from({ length: cells }, (_, at) => (
        <View key={at} style={[s.cell, at % 2 === 0 && s.dark]} />
      ))}
    </View>
  );
}

/** The scale and the studs: nothing in it changes while a map is looked at. */
const Edge = memo(function Edge({ width, height }: Size) {
  const across = { start: MARGIN, width, height: SCALE };
  const upright = { top: MARGIN, height, width: SCALE };
  const near = (MARGIN - SCALE) / 2 + 0.5;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={[s.edge, across, { top: near }]}>
        <Side along={width} />
      </View>
      <View style={[s.edge, across, { bottom: near }]}>
        <Side along={width} />
      </View>
      <View style={[s.edge, upright, { start: near }]}>
        <Side along={height} down />
      </View>
      <View style={[s.edge, upright, { end: near }]}>
        <Side along={height} down />
      </View>
      <Stud place={s.topLeft} />
      <Stud place={s.topRight} />
      <Stud place={s.bottomLeft} />
      <Stud place={s.bottomRight} />
    </View>
  );
});

/** An old map on the table: worn paper, the scale around its picture, four studs. `size` is the window in it. */
export function Paper({ size, children }: Readonly<{ size: Size; children: ReactNode }>) {
  return (
    <View style={[s.paper, { width: size.width + MARGIN * 2, height: size.height + MARGIN * 2 }]}>
      {children}
      <Edge {...size} />
    </View>
  );
}

const INK = "#5C3B1E";

const s = StyleSheet.create({
  paper: {
    alignSelf: "center",
    padding: MARGIN,
    borderRadius: 5,
    backgroundColor: "#EBD2A0",
    boxShadow: "0 12px 26px #1A0D058C, 0 2px 5px #1A0D0566, inset 0 0 18px #A9743566",
  },
  edge: { position: "absolute", borderWidth: 0.5, borderColor: INK },
  side: { flex: 1, flexDirection: "row" },
  down: { flexDirection: "column" },
  cell: { flex: 1, backgroundColor: "#F8E9C6" },
  dark: { backgroundColor: INK },
  topLeft: { start: -1, top: -1 },
  topRight: { end: -1, top: -1 },
  bottomLeft: { start: -1, bottom: -1 },
  bottomRight: { end: -1, bottom: -1 },
});
