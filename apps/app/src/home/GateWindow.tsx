import { EXPEDITION as c } from "@questify/shared";
import type { ReactNode } from "react";
import { Image, StyleSheet, View } from "react-native";
import { ART } from "#src/art/registry.ts";
import { EventCover, type Covered } from "#src/join/EventCover.tsx";
import { Bone } from "#src/motion/Skeleton.tsx";

/** The arch takes this share of the window's height, from its point down to where its sides are straight. */
const ARCH = 0.42;

/** An event's own picture, seen through the arch of its gate; null while it is on its way. `children` lie on its lower edge. */
export function GateWindow({
  event,
  past = false,
  height,
  children,
}: Readonly<{ event: Covered | null; past?: boolean; height: number; children?: ReactNode }>) {
  return (
    <View style={{ height }}>
      <View style={s.window}>
        {event === null ? (
          <Bone height="100%" radius={0} />
        ) : (
          <EventCover event={event} past={past} />
        )}
        <View style={[s.sides, { top: height * ARCH - 1 }]} />
        <Image
          source={ART["gate-arch"]}
          resizeMode="stretch"
          fadeDuration={0}
          accessible={false}
          importantForAccessibility="no"
          style={[s.arch, { height: height * ARCH }]}
        />
      </View>
      {children === undefined ? null : <View style={s.sill}>{children}</View>}
    </View>
  );
}

const s = StyleSheet.create({
  window: { flex: 1, overflow: "hidden", borderBottomStartRadius: 14, borderBottomEndRadius: 14 },
  sides: {
    position: "absolute",
    bottom: 0,
    start: 0,
    end: 0,
    borderWidth: 1.5,
    borderTopWidth: 0,
    borderBottomStartRadius: 14,
    borderBottomEndRadius: 14,
    borderColor: c.edge,
  },
  arch: { position: "absolute", top: 0, start: 0, width: "100%" },
  sill: {
    position: "absolute",
    bottom: 9,
    start: 10,
    end: 10,
    flexDirection: "row",
    justifyContent: "space-between",
  },
});
