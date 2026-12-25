import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { Breathe } from "#src/motion/Breathe.tsx";
import { Loading } from "#src/motion/Skeleton.tsx";
import { Ground } from "#src/trail/Ground.tsx";
import { Scene } from "#src/trail/Scene.tsx";
import { Stones } from "#src/trail/Stones.tsx";
import { roadAhead } from "#src/trail/trail-path.ts";

/** The lantern, and its light on the ground around it. */
const [LANTERN, LIGHT] = [64, 240];

/** The trail while its first list is on the way: the dark road, and one lantern that waits in the middle of it. */
export function TrailAhead({
  width,
  height,
  column,
}: Readonly<{ width: number; height: number; column: number }>) {
  const stones = useMemo(() => roadAhead(column, height), [column, height]);
  return (
    <View style={s.fill}>
      <Ground width={width} height={height} near={0} />
      <Scene width={column} height={height}>
        <Stones stones={stones} playing={undefined} />
      </Scene>
      <View pointerEvents="none" style={s.middle}>
        <Loading>
          <Breathe grow={0.05} style={s.light}>
            <Art name="light-lantern" size={LIGHT} style={StyleSheet.absoluteFill} />
            <Art name="lantern-lit" size={LANTERN} />
          </Breathe>
        </Loading>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  middle: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  light: { width: LIGHT, height: LIGHT, alignItems: "center", justifyContent: "center" },
});
