import { useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { InFront } from "#src/components/sheet-count.ts";

/**
 * The halves of a page, one of which shows. A half begins when it is opened, and then it stays: coming back to it finds it
 * where it was left. While another one shows, nothing in it plays (`useInView`).
 */
export function Halves<Name extends string>({
  shows,
  halves,
}: Readonly<{ shows: Name; halves: Readonly<Record<Name, ReactNode>> }>) {
  const [opened, setOpened] = useState<readonly Name[]>([shows]);
  if (!opened.includes(shows)) setOpened([...opened, shows]);
  return opened.map((name) => (
    <InFront.Provider key={name} value={name === shows}>
      <View style={name === shows ? s.shows : s.stays}>{halves[name]}</View>
    </InFront.Provider>
  ));
}

const s = StyleSheet.create({ shows: { flex: 1 }, stays: { display: "none" } });
