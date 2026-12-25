import { EXPEDITION as c } from "@questify/shared";
import { StyleSheet, View } from "react-native";
import { AppText } from "#src/components/AppText.tsx";

type NameProps = Readonly<{ name: string; lines?: number; waits?: boolean; small?: boolean }>;

const Name = ({ name, lines = 1, waits, small }: NameProps) => (
  <AppText
    variant="label"
    numberOfLines={lines}
    maxFontSizeMultiplier={1.25}
    style={[s.name, waits && s.pale, small && s.little]}
  >
    {name}
  </AppText>
);

/**
 * A title on its brass plate, held by two screws: on the plinth of the stage, in the locker, beside the road of levels.
 * One that still `waits` is dull: its words are as easy to read, but no light falls on it. A `small` one has no screws, so
 * the whole of it is for its words.
 */
export function NamePlate({ height = 28, ...name }: NameProps & Readonly<{ height?: number }>) {
  const { waits, small } = name;
  const screw = small ? null : <View style={s.screw} />;
  return (
    <View style={[s.plate, { minHeight: height }, waits && s.dull, small && s.tight]}>
      {screw}
      <Name {...name} />
      {screw}
    </View>
  );
}

const s = StyleSheet.create({
  plate: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    maxWidth: "100%",
    paddingHorizontal: 9,
    paddingVertical: 2,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: "#6B4317",
    backgroundColor: "#D5A65C",
    boxShadow: "inset 0 1px 0 #FFE7AEB3, inset 0 -2px 3px #8A5A1C73, 0 3px 7px #12070166",
  },
  dull: {
    borderColor: "#8A6331",
    backgroundColor: "#4E371F",
    boxShadow: "inset 0 1px 0 #A67B4259, 0 3px 7px #12070166",
  },
  screw: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: "#7A4E1A",
    boxShadow: "inset 0 1px 1px #3A2410B3, 0 1px 0 #FFE7AE80",
  },
  name: { flexShrink: 1, color: c.ink, fontSize: 13, lineHeight: 19, textAlign: "center" },
  pale: { color: c.sand },
  tight: { paddingHorizontal: 5 },
  little: { fontSize: 12, lineHeight: 17 },
});
