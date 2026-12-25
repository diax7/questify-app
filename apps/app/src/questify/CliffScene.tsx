import { EXPEDITION as c } from "@questify/shared";
import { Animated, Image, StyleSheet, View } from "react-native";
import { ART } from "#src/art/registry.ts";
import type { CliffRoom, PostParts, RoadStone } from "#src/questify/cliff.ts";
import { at } from "#src/screens/CharacterStage.tsx";

/** The painted cliff, from the summit under the night sky to the palms at its foot. */
export const Cliff = ({ room }: Readonly<{ room: CliffRoom }>) =>
  room.pieces.map(({ art, top, height }) => (
    <Image
      key={top}
      source={ART[art]}
      accessible={false}
      importantForAccessibility="no"
      fadeDuration={0}
      resizeMode="stretch"
      style={at({ x: 0, y: top, width: room.width, height })}
    />
  ));

/** The light of a lamp on the rock. It grows out of the flame as the lamp catches fire. */
export const LampLight = ({
  place,
  light,
}: Readonly<{ place: PostParts["light"]; light: Animated.Value }>) => (
  <Animated.Image
    source={ART["light-lantern"]}
    accessible={false}
    importantForAccessibility="no"
    fadeDuration={0}
    style={[
      at(place),
      {
        opacity: light.interpolate({ inputRange: [0, 1], outputRange: [0, 0.78] }),
        transform: [{ scale: light.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }],
      },
    ]}
  />
);

const Stone = ({
  stone,
  size,
  lit,
}: Readonly<{ stone: RoadStone; size: number; lit: boolean }>) => (
  <View
    style={[
      at({ x: stone.x - size / 2, y: stone.y - size / 3, width: size, height: size / 1.5 }),
      { borderRadius: size / 3, transform: [{ rotate: `${stone.turn}deg` }] },
      lit ? s.lit : s.dark,
    ]}
  />
);

/** The road to the next post. Its stones are dark; those that were walked shine, and catch the light before its lamp does. */
export const RoadPart = ({
  room,
  stones,
  light,
}: Readonly<{
  room: CliffRoom;
  stones: readonly RoadStone[];
  /** The light of the post they lead to; null while nobody has walked there. */
  light: Animated.Value | null;
}>) => {
  const size = 41 * room.scale;
  const road = (lit: boolean) =>
    stones.map((stone) => <Stone key={stone.y} stone={stone} size={size} lit={lit} />);
  return (
    <>
      {road(false)}
      {light === null ? null : (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: light.interpolate(FIRST) }]}>
          {road(true)}
        </Animated.View>
      )}
    </>
  );
};

/** The road is walked before the lamp at its end burns. */
const FIRST = { inputRange: [0, 0.5, 1], outputRange: [0, 1, 1] };

const s = StyleSheet.create({
  lit: { backgroundColor: c.gold, boxShadow: "0 0 7px #E8BC7080" },
  dark: { backgroundColor: "#7A5A36" },
});
