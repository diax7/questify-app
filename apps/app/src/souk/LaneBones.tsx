import { StyleSheet, View } from "react-native";
import { PAGE } from "#src/event/stage.ts";
import { Bone, Loading } from "#src/motion/Skeleton.tsx";
import { BETWEEN } from "#src/souk/shelves.ts";

const BOARDS = [0, 1] as const;
const SIDES = [0, 1] as const;

/** The shelves while the shop is on its way: two boards with two prizes each. */
export function LaneBones({ width }: Readonly<{ width: number }>) {
  const place = (width - PAGE * 2 - BETWEEN) / 2;
  return (
    <Loading>
      <View style={s.bones}>
        {BOARDS.map((board) => (
          <View key={board} style={s.board}>
            {SIDES.map((side) => (
              <View key={side} style={[s.prize, { width: place }]}>
                <Bone height={Math.round(place * 0.72)} radius={12} />
                <Bone width="74%" height={15} radius={8} />
                <Bone width="44%" height={24} radius={12} />
              </View>
            ))}
          </View>
        ))}
      </View>
    </Loading>
  );
}

const s = StyleSheet.create({
  bones: { opacity: 0.28, gap: 30, paddingHorizontal: PAGE, paddingTop: 12 },
  board: { flexDirection: "row", gap: BETWEEN },
  prize: { gap: 12 },
});
