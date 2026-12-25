import { StyleSheet, View } from "react-native";
import { Painted } from "#src/art/Painted.tsx";

/** The upper part of the picture: the tread that catches the light, and the bright edge under it. */
export const TREAD = 0.29;

/**
 * The picture has a joint near each end. A step as wide as the page shows them, and the next one a little further out, as
 * a mason lays them; a block of the podium is one uncut stone, so it shows the middle half.
 */
const LAID = {
  even: { start: 0, width: "100%" },
  odd: { start: "-12%", width: "124%" },
  uncut: { start: "-50%", width: "200%" },
} as const;

/** The colour each of the two has on the whole: the words on a stone can be read before its picture is there. */
const QUIET = "#4C290A";
const LIT = "#EAAA54";

/**
 * One stone of the stairs, as wide as its box: in the quiet light of the night, or with a lantern before it. Its tread is
 * as deep as `tread` and the rest is its front, so a near step and a block of the podium are cut from the same picture.
 */
export function Stone({
  height,
  tread,
  lit = false,
  laid = "even",
}: Readonly<{ height: number; tread: number; lit?: boolean; laid?: keyof typeof LAID }>) {
  const picture = lit ? "climb-step-lit" : "climb-step";
  const across = LAID[laid];
  const front = height - tread;
  const whole = front / (1 - TREAD);
  return (
    <View style={{ height, backgroundColor: lit ? LIT : QUIET }}>
      <View style={[s.piece, { top: 0, height: tread }]}>
        <Painted name={picture} style={[s.picture, across, { height: tread / TREAD }]} />
      </View>
      <View style={[s.piece, { top: tread, height: front }]}>
        <Painted
          name={picture}
          style={[s.picture, across, { height: whole, top: -whole * TREAD }]}
        />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  picture: { position: "absolute", top: 0 },
  piece: { position: "absolute", start: 0, end: 0, overflow: "hidden" },
});
