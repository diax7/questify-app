import { useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { GAP } from "#src/event/Coming.tsx";
import { halvesDealer, OWN, type Dealt } from "#src/event/halves.ts";

/** One of the organizer's parts, with the name it has in their order. */
export type ListPart = Readonly<{ key: string; block: ReactNode }>;

/** A part that says how high it is. While nothing is drawn of it, it takes no space among the others either. */
function Told({
  onHeight,
  children,
}: Readonly<{ onHeight: (height: number) => void; children: ReactNode }>) {
  const [empty, setEmpty] = useState(false);
  return (
    <View
      onLayout={({ nativeEvent: { layout } }) => {
        setEmpty(layout.height === 0);
        onHeight(layout.height);
      }}
      style={[s.told, empty && s.empty]}
    >
      {children}
    </View>
  );
}

const UNDEALT: Dealt = { first: new Set(), alone: false };

/**
 * Home on a wide screen: two halves beside each other, neither of them empty; what would stand alone has the middle. The
 * parts are dealt out as soon as their heights are known, while the page is still coming into view.
 */
export function Halves({ own, parts }: Readonly<{ own: ReactNode; parts: readonly ListPart[] }>) {
  const [deal] = useState(halvesDealer);
  const [{ first, alone }, setDealt] = useState(UNDEALT);
  const keys = parts.map(({ key }) => key);
  const told = (key: string) => (height: number) => {
    const dealt = deal(keys, key, height);
    if (dealt !== null) setDealt(dealt);
  };
  const half = alone ? s.whole : s.half;
  const draw = (some: readonly ListPart[]) =>
    some.map(({ key, block }) => (
      <Told key={key} onHeight={told(key)}>
        {block}
      </Told>
    ));
  return (
    <View style={alone ? s.alone : s.two}>
      <View style={half}>
        <Told onHeight={told(OWN)}>{own}</Told>
        {draw(parts.filter(({ key }) => first.has(key)))}
      </View>
      <View style={half}>{draw(parts.filter(({ key }) => !first.has(key)))}</View>
    </View>
  );
}

const s = StyleSheet.create({
  two: { flexDirection: "row", alignItems: "flex-start", gap: 24 },
  half: { flex: 1, minWidth: 0, gap: GAP },
  alone: { width: "100%", maxWidth: 760, alignSelf: "center" },
  whole: { gap: GAP },
  told: { gap: GAP },
  empty: { marginBottom: -GAP },
});
