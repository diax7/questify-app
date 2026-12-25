import { EXPEDITION as c, type ProfileItem } from "@questify/shared";
import { memo } from "react";
import { Animated, Pressable, StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { IDEA_ART } from "#src/art/meaning.ts";
import type { Me } from "#src/auth/player.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { Enter } from "#src/motion/Enter.tsx";
import { beat } from "#src/motion/timing.ts";
import { LampLight, RoadPart } from "#src/questify/CliffScene.tsx";
import { stonesFrom, type CliffRoom, type PostParts } from "#src/questify/cliff.ts";
import { ItemPreview } from "#src/questify/ItemPreview.tsx";
import { NamePlate } from "#src/questify/NamePlate.tsx";
import { stoneLabel, type Stone } from "#src/questify/journey.ts";
import { LevelBadge } from "#src/questify/LevelBadge.tsx";
import type { Standing } from "#src/questify/standing.ts";
import { useLate } from "#src/questify/use-lit-road.ts";
import { at } from "#src/screens/CharacterStage.tsx";

/** How much is seen of what still waits. */
const WAITS = 0.5;
/** How far the crest lies over what stands there. */
const OVER = 11;
/** How far the ring round a post stands from what it holds. */
const AROUND = 4;

/** The lamp of a post. The burning one comes over the other as the post is reached. */
function Lamp({ parts, light }: Readonly<{ parts: PostParts; light: Animated.Value }>) {
  const { width, height } = parts.lamp;
  const picture = { size: width, aspect: width / height };
  return (
    <View pointerEvents="none" style={[at(parts.lamp), parts.turned && s.turned]}>
      <Art name="post-unlit" {...picture} />
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: light }]}>
        <Art name="post-lit" {...picture} />
      </Animated.View>
    </View>
  );
}

/** Round the player's own post lies a steady light, round the next one a thin line of brass. The others have nothing. */
function Ring({ standing, radius }: Readonly<{ standing: Standing; radius: number }>) {
  if (standing !== "own" && standing !== "next") return null;
  const place = [s.ring, { borderRadius: radius + AROUND }];
  return standing === "next" ? (
    <View style={[place, s.edge]} />
  ) : (
    <Enter rise={0} style={[place, s.glow]}>
      {null}
    </Enter>
  );
}

type GiftProps = Readonly<{
  item: ProfileItem;
  me: Me;
  size: number;
  standing: Standing;
  /** The lamp of the post: what stands there comes out of the dark with it. */
  light: Animated.Value;
}>;

/** A frame or a character, on the player's own. */
function Face({ item, me, size, standing, light }: GiftProps) {
  const opacity = light.interpolate({ inputRange: [0, 1], outputRange: [WAITS, 1] });
  return (
    <View>
      <Ring standing={standing} radius={size / 2} />
      <Animated.View style={{ opacity }}>
        <ItemPreview item={item} me={me} size={size} locked={false} />
      </Animated.View>
    </View>
  );
}

/**
 * A title on its plate. Brass comes over the dull one as the post is reached; before and after that there is one plate,
 * so its name stands there once.
 */
function Plate({ item, standing, light }: GiftProps) {
  const { language } = useI18n();
  const name = item.name[language];
  const reached = standing === "own" || standing === "reached";
  const shone = useLate(reached, beat.count);
  const turns = reached && !shone;
  return (
    <View style={s.plate}>
      <Ring standing={standing} radius={7} />
      <NamePlate name={name} lines={2} waits={!reached || turns} />
      {turns ? (
        <Animated.View aria-hidden style={[StyleSheet.absoluteFill, { opacity: light }]}>
          <NamePlate name={name} lines={2} />
        </Animated.View>
      ) : null}
    </View>
  );
}

/** The road that leaves a post and the light of its lamp: everything that lies on the ground, under all the posts. */
export const PostGround = memo(function PostGround({
  room,
  parts,
  level,
  light,
  walked,
}: Readonly<{
  room: CliffRoom;
  parts: PostParts;
  level: number;
  light: Animated.Value;
  /** The light of the post the road leads to; null while nobody has walked there. */
  walked: Animated.Value | null;
}>) {
  return (
    <>
      <LampLight place={parts.light} light={light} />
      <RoadPart room={room} stones={stonesFrom(room, level)} light={walked} />
    </>
  );
});

/** The number of a post, fixed to the lower edge of what stands there. The next one has its lock beside it. */
const Crest = ({ thing, level, standing }: CrestProps) => (
  <View
    pointerEvents="none"
    style={[at({ ...thing, y: thing.y + thing.height - OVER }), s.middle, s.top]}
  >
    <View>
      <LevelBadge level={level} />
      {standing === "next" ? <Art name={IDEA_ART.locked} size={18} style={s.lock} /> : null}
    </View>
  </View>
);
type CrestProps = Readonly<{ thing: PostParts["thing"]; level: number; standing: Standing }>;

/** One post of the road: its lamp, what its level gives, if anything, and the crest. A tap opens it. */
export const RoadPost = memo(function RoadPost({
  stone,
  xp,
  me,
  parts,
  standing,
  light,
  onOpen,
}: Readonly<{
  stone: Stone;
  /** All the player has. */
  xp: number;
  me: Me;
  parts: PostParts;
  standing: Standing;
  light: Animated.Value;
  onOpen: (level: number) => void;
}>) {
  const { t, language } = useI18n();
  const { level, item } = stone;
  const { thing } = parts;
  const size = thing.height;
  const label = stoneLabel(t, language, stone, xp);
  const plate = item?.kind === "title";
  const Gift = plate ? Plate : Face;
  return (
    <>
      <Lamp parts={parts} light={light} />
      {item === null ? (
        <View
          accessible
          accessibilityRole="image"
          accessibilityLabel={label}
          style={[at(thing), s.middle]}
        >
          <LevelBadge level={level} size={size * 0.9} />
        </View>
      ) : (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={label}
            onPress={() => onOpen(level)}
            hitSlop={{ bottom: 22 }}
            style={({ pressed }) => [at(thing), s.middle, plate && s.hangs, pressed && s.pressed]}
          >
            <Gift item={item} me={me} size={size} standing={standing} light={light} />
          </Pressable>
          <Crest thing={thing} level={level} standing={standing} />
        </>
      )}
    </>
  );
});

const s = StyleSheet.create({
  turned: { transform: [{ scaleX: -1 }] },
  middle: { alignItems: "center", justifyContent: "center" },
  top: { justifyContent: "flex-start" },
  /** A plate grows upwards, so the crest is always fixed to its lower edge. */
  hangs: { justifyContent: "flex-end", paddingBottom: OVER - 6 },
  plate: { maxWidth: "100%" },
  pressed: { transform: [{ scale: 0.95 }] },
  ring: { position: "absolute", top: -AROUND, bottom: -AROUND, start: -AROUND, end: -AROUND },
  glow: { borderWidth: 2, borderColor: c.gold, boxShadow: "0 0 24px 9px #F3C878B3" },
  edge: { borderWidth: 1.5, borderColor: "#C99A4E" },
  lock: { position: "absolute", start: 27, bottom: 5 },
});
