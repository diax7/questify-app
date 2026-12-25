import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c } from "@questify/shared";
import { memo, useEffect, useState } from "react";
import { Animated, Pressable, StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { IDEA_ART } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";
import { SponsorMark } from "#src/event/PresentedBy.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { Halo } from "#src/motion/Breathe.tsx";
import { useReduceMotion } from "#src/motion/settings.ts";
import { beat, ease, nativeDriver } from "#src/motion/timing.ts";
import { RING, type Reach } from "#src/places/board.ts";
import { givesOf, HERE, reachOf, TOUCH } from "#src/places/lay-out.ts";
import type { Point } from "#src/places/lens.ts";
import type { Face, Spot, SpotQuest } from "#src/places/spots.ts";

/** Everything of a pin lies in a box around the point it points to, so it stays on that point at any size. */
const BOX = 108;
const MID = BOX / 2;

/** Rises when it is chosen, and sinks back. */
function useLift(chosen: boolean): Animated.Value {
  const moves = useReduceMotion() === false;
  const [lift] = useState(() => new Animated.Value(chosen ? 1 : 0));
  useEffect(() => {
    const toValue = chosen ? 1 : 0;
    if (!moves) {
      lift.setValue(toValue);
      return undefined;
    }
    const run = Animated.timing(lift, {
      toValue,
      duration: beat.arrive,
      easing: chosen ? ease.settle : ease.out,
      useNativeDriver: nativeDriver,
      isInteraction: false,
    });
    run.start();
    return () => run.stop();
  }, [chosen, moves, lift]);
  return lift;
}

/** A small sign at the foot of a head: the quest is done, or its answer waits for the event's team. */
function Corner({ look }: Pick<SpotQuest["view"], "look">) {
  if (look === "waiting") return <Art name={IDEA_ART.time} size={17} style={s.corner} />;
  if (look !== "done") return null;
  return (
    <View style={[s.corner, s.check]}>
      <Ionicons name="checkmark-sharp" size={10} color={c.cream} aria-hidden />
    </View>
  );
}

/** The lantern: it burns as on the trail. A shut one that is dark has a padlock instead. */
function Lantern({
  look,
  lit,
  size,
}: Pick<SpotQuest["view"], "look" | "lit"> & Readonly<{ size: number }>) {
  if (look === "shut" && !lit)
    return <Ionicons name="lock-closed" size={size * 0.46} color={c.shade} aria-hidden />;
  return (
    <>
      {lit ? <Art name="light-lantern" size={size * 1.5} style={s.light} /> : null}
      <Art
        name={lit ? "lantern-lit" : "lantern-unlit"}
        size={Math.round(size * 0.45)}
        aspect={165 / 288}
      />
    </>
  );
}

/** The head of a pin with its lantern. */
function Head({
  quest,
  small,
  chosen,
  next,
}: Readonly<{ quest: SpotQuest; small: boolean; chosen: boolean; next: boolean }>) {
  const { look, lit } = quest.view;
  const size = small ? 27 : 35;
  const shape = {
    width: size,
    height: size,
    borderRadius: size / 2,
    borderBottomEndRadius: 3,
    transform: [{ rotate: "45deg" }],
  };
  return (
    <View style={[s.head, { width: size, height: size }]}>
      <View
        style={[
          s.shape,
          shape,
          look === "shut" && s.shut,
          lit && s.lit,
          chosen && s.lifted,
          next && s.next,
        ]}
      />
      <Lantern look={look} lit={lit} size={size} />
      <Corner look={look} />
    </View>
  );
}

/** What a quest gives, under its pin. */
function Gives({ quest, shown }: Pick<Spot, "quest"> & Readonly<{ shown: boolean }>) {
  const points = quest === null || !shown ? null : givesOf(quest);
  if (points === null) return null;
  return (
    <View style={s.plate}>
      <AppText variant="label" maxFontSizeMultiplier={1} style={s.gives}>
        {points}
      </AppText>
    </View>
  );
}

/** The sign of a place that is no quest. */
export function Sign({
  face,
  size,
  chosen = false,
}: Readonly<{ face: Face; size: number; chosen?: boolean }>) {
  const { art, icon, sponsor } = face;
  return (
    <View
      style={[s.sign, { width: size, height: size, borderRadius: size / 2 }, chosen && s.lifted]}
    >
      {sponsor === undefined ? null : <SponsorMark sponsor={sponsor} />}
      {art === undefined ? null : <Art name={art} size={Math.round(size * 0.7)} />}
      {icon === undefined ? null : (
        <Ionicons name={icon} size={Math.round(size * 0.52)} color={c.leather} aria-hidden />
      )}
    </View>
  );
}

/** "You are here", over the pin of the last scan; under it for one at the upper edge of the paper. */
function Here({ reach: { above, below }, low }: Readonly<{ reach: Reach; low: boolean }>) {
  const { t } = useI18n();
  return (
    <View
      style={[s.here, low ? { top: MID + below + HERE.off } : { bottom: MID + above + HERE.off }]}
    >
      <AppText variant="label" numberOfLines={1} maxFontSizeMultiplier={1} style={s.hereWord}>
        {t("mapsView.here")}
      </AppText>
    </View>
  );
}

/** The board never mirrors (`Directed` in `MapBoard`), so `start` is its left in both languages. */
const ofBox = (at: Point) => ({ start: at.x - MID, top: at.y - MID });

type Standing = Readonly<{
  at: Point;
  /** Keeps it in its size while the paper grows under it. */
  upright: Animated.AnimatedInterpolation<number>;
  /** 0 before it has dropped onto the map, 1 once it lies there. */
  dropped: Animated.Value;
}>;

/** Light around the next stop of the trail: the one thing on the map that is alive. */
const Light = () => (
  <View pointerEvents="none" style={s.shine}>
    <Halo size={54} color={c.gleam} />
  </View>
);

/** How a pin stands while it falls onto the map, and while it is chosen. */
function motionOf(dropped: Animated.Value, lift: Animated.Value, height: number) {
  const seen = dropped.interpolate({
    inputRange: [0, 0.5],
    outputRange: [0, 1],
    extrapolate: "clamp",
  });
  const falls = dropped.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] });
  const rises = lift.interpolate({ inputRange: [0, 1], outputRange: [0, -height] });
  const scale = lift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.15] });
  return { seen, body: { transform: [{ translateY: Animated.add(falls, rises) }, { scale }] } };
}

/** What stands on the paper: the head with its lantern, or the round sign of a place. */
function Body({
  spot,
  small,
  chosen,
  low,
}: Readonly<{ spot: Spot; small: boolean; chosen: boolean; low: boolean }>) {
  const { quest, here, face, next } = spot;
  return (
    <>
      {quest === null ? (
        <View style={[s.middle, { top: MID - 15 }]}>
          <Sign face={face} size={30} chosen={chosen} />
        </View>
      ) : (
        <View style={[s.middle, { bottom: MID + (small ? 5 : 7) }]}>
          <Head {...{ quest, small, chosen, next }} />
        </View>
      )}
      {here ? <Here reach={reachOf(spot, small)} low={low} /> : null}
    </>
  );
}

/** The chosen pin lies over the others, then the next stop, and a quest over a place. */
const orderOf = ({ quest, next }: Spot, chosen: boolean): number =>
  chosen ? 4 : next ? 3 : quest === null ? 1 : 2;

type Pressing = Readonly<{
  spot: Spot;
  chosen: boolean;
  onPress: (spot: Spot) => void;
  /** Somebody goes through the pins with the keys: this one has to be seen. */
  onFocus: (spot: Spot) => void;
}>;

/** Where a finger meets a pin: larger than what is drawn. */
const Touch = ({ spot, chosen, onPress, onFocus }: Pressing) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={spot.quest?.view.said ?? spot.name}
    accessibilityState={{ selected: chosen }}
    aria-pressed={chosen}
    onPress={() => onPress(spot)}
    onFocus={() => onFocus(spot)}
    style={[s.touch, spot.quest === null ? s.onSign : s.onHead]}
  />
);

/** One pin on the map: a lantern for a quest, a small round sign for everything else. */
export const Pin = memo(function Pin({
  spot,
  small,
  chosen,
  low,
  onPress,
  onFocus,
  at,
  upright,
  dropped,
}: Standing & Pressing & Readonly<{ small: boolean; low: boolean }>) {
  const lift = useLift(chosen);
  const { quest, next } = spot;
  const { seen, body } = motionOf(dropped, lift, quest === null ? 4 : 9);
  return (
    <Animated.View
      pointerEvents="box-none"
      style={[s.box, ofBox(at), { zIndex: orderOf(spot, chosen), transform: [{ scale: upright }] }]}
    >
      <Animated.View pointerEvents="none" style={[s.ground, { opacity: lift }]} />
      {next && !chosen ? <Light /> : null}
      <Animated.View pointerEvents="none" style={[s.whole, body, { opacity: seen }]}>
        <Body spot={spot} small={small} chosen={chosen} low={low} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[s.middle, s.under, { opacity: seen }]}>
        <Gives quest={quest} shown={chosen || !small} />
      </Animated.View>
      <Touch spot={spot} chosen={chosen} onPress={onPress} onFocus={onFocus} />
    </Animated.View>
  );
});

/** Several pins that would hide each other: how many, and a way to come closer. */
export const Ring = memo(function Ring({
  count,
  label,
  onPress,
  at,
  upright,
  dropped,
}: Standing & Readonly<{ count: string; label: string; onPress: () => void }>) {
  return (
    <Animated.View
      pointerEvents="box-none"
      style={[s.box, ofBox(at), { zIndex: 2, opacity: dropped, transform: [{ scale: upright }] }]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        style={({ pressed }) => [s.ring, pressed && s.pressed]}
      >
        <AppText variant="label" maxFontSizeMultiplier={1.1} style={s.count}>
          {count}
        </AppText>
      </Pressable>
    </Animated.View>
  );
});

/** A part around the point a pin points to, in its box. */
const areaOf = ({ side, above, below }: Reach) => ({
  start: MID - side,
  top: MID - above,
  width: side * 2,
  height: above + below,
});

const s = StyleSheet.create({
  box: { position: "absolute", width: BOX, height: BOX },
  whole: StyleSheet.absoluteFill,
  middle: { position: "absolute", start: 0, end: 0, alignItems: "center" },
  under: { top: MID + 3 },
  head: { alignItems: "center", justifyContent: "center" },
  shape: {
    position: "absolute",
    backgroundColor: c.ivory,
    borderWidth: 2,
    borderColor: c.gold,
    boxShadow: "2px 2px 5px #2A170A80",
  },
  shut: { backgroundColor: c.sand, borderColor: c.edge },
  lit: { backgroundColor: c.night, borderColor: c.gold },
  light: { position: "absolute" },
  corner: { position: "absolute", end: -6, bottom: -2 },
  plate: {
    minWidth: 24,
    height: 17,
    paddingHorizontal: 5,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: c.ivory,
    boxShadow: "0 1px 3px #2A170A80",
  },
  check: {
    width: 17,
    height: 17,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: c.pine,
    borderWidth: 1.5,
    borderColor: c.ivory,
  },
  gives: { fontSize: 11.5, lineHeight: 16, color: c.ink },
  sign: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: c.ivory,
    borderWidth: 1.5,
    borderColor: c.edge,
    boxShadow: "0 1px 4px #2A170A73",
  },
  // The chosen one has the green of an action around it: enough to tell it without its rise.
  lifted: {
    borderColor: c.pine,
    borderWidth: 3,
    boxShadow: "0 0 0 3px #FFE7AED9, 0 3px 7px #2A170A99",
  },
  // Its shadow on the paper, now that it stands higher.
  ground: {
    position: "absolute",
    start: MID - 8,
    top: MID - 3,
    width: 16,
    height: 6,
    borderRadius: 4,
    backgroundColor: "#2A170A73",
  },
  // The next stop has a ring of brass around it, chosen or not: its button under the map wears the same.
  next: { boxShadow: `0 0 0 2px ${c.ivory}, 0 0 0 5px ${c.gold}, 3px 3px 8px 4px #2A170A80` },
  shine: {
    ...StyleSheet.absoluteFill,
    bottom: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  here: {
    position: "absolute",
    alignSelf: "center",
    height: HERE.height,
    paddingHorizontal: HERE.side,
    borderRadius: 10,
    justifyContent: "center",
    backgroundColor: c.pine,
    boxShadow: "0 0 0 2px #FFFCF3, 0 2px 5px #2A170A80",
  },
  hereWord: { fontSize: 11.5, lineHeight: 18, color: c.cream },
  touch: { position: "absolute" },
  onSign: areaOf(TOUCH.sign),
  onHead: areaOf(TOUCH.head),
  ring: {
    position: "absolute",
    ...areaOf(RING),
    borderRadius: RING.side,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: c.night,
    borderWidth: 2,
    borderColor: c.gold,
    boxShadow: "0 2px 6px #2A170A80",
  },
  pressed: { transform: [{ scale: 0.94 }] },
  count: { fontSize: 16, lineHeight: 22, color: c.cream },
});
