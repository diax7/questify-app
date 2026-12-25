import { useLocalSearchParams } from "expo-router";
import { useMemo } from "react";
import { DoorScreen } from "#src/join/DoorScreen.tsx";
import { doorAt } from "#src/join/door.ts";

/** The card behind an event's join code (FR-121) or the code of a rehearsal (T-211). `show=rules` opens it at its rules. */
export default function JoinScreen() {
  const { code, via, show } = useLocalSearchParams<{ code: string; via?: string; show?: string }>();
  const door = useMemo(() => doorAt(String(code), via), [code, via]);
  return <DoorScreen key={door.place} door={door} showRules={show === "rules"} />;
}
