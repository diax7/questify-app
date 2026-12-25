import { EXPEDITION as c } from "@questify/shared";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

/** How wide the head of a stud is. */
export const STUD = 13;

/** A brass stud that holds a paper: a map on its table, a notice on the event's board. */
export const Stud = ({ place }: Readonly<{ place: StyleProp<ViewStyle> }>) => (
  <View pointerEvents="none" style={[s.stud, place]}>
    <View style={s.shine} />
  </View>
);

const s = StyleSheet.create({
  stud: {
    position: "absolute",
    width: STUD,
    height: STUD,
    borderRadius: 7,
    alignItems: "center",
    paddingTop: 2.5,
    backgroundColor: c.edge,
    borderWidth: 0.5,
    borderColor: "#7A4E1C",
    boxShadow: "0 2px 4px #1A0D0599, inset 0 -2px 3px #8A5A1C99",
  },
  shine: { width: 5, height: 3, borderRadius: 2, backgroundColor: c.gleam },
});
