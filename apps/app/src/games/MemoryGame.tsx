import {
  EXPEDITION as c,
  MISMATCH_MS,
  formatNumber,
  memoryMatchV1,
  type MemoryParams,
  type MessageKey,
} from "@questify/shared";
import * as Haptics from "#src/platform/haptics.ts";
import { useEffect, useRef, useState } from "react";
import { Animated, Pressable, StyleSheet } from "react-native";
import { Art } from "#src/art/Art.tsx";
import type { ArtName } from "#src/art/registry.ts";
import { useReduceMotion } from "#src/motion/settings.ts";
import { beat, nativeDriver } from "#src/motion/timing.ts";
import { GamePicture, useGameArt } from "#src/games/art.tsx";
import { GameStatus, useTimeLeft } from "#src/games/GameStatus.tsx";
import { InRoom, type Room } from "#src/games/room.tsx";
import { faceUp, useRound, type Finished } from "#src/games/round.ts";
import { Directed } from "#src/i18n/Directed.tsx";
import { useI18n } from "#src/i18n/provider.tsx";

/** The default card pictures (ADR-215), one per pair. Each is a whole card, frame and all. */
const CARDS = [
  { art: "card-coffee", name: "games.picture.coffee" },
  { art: "card-cap", name: "games.picture.cap" },
  { art: "card-gift", name: "games.picture.gift" },
  { art: "card-tote", name: "games.picture.tote" },
  { art: "card-gem", name: "games.picture.gem" },
  { art: "card-compass", name: "games.picture.compass" },
  { art: "card-crown", name: "games.picture.crown" },
  { art: "card-key", name: "games.picture.key" },
  { art: "card-chest", name: "games.picture.chest" },
  { art: "card-hourglass", name: "games.picture.hourglass" },
] as const satisfies readonly { art: ArtName; name: MessageKey }[];

const GAP = 8;
const WIDEST = 520;

const haptic = (run: () => Promise<void>) => void run().catch(() => undefined);

/** One card: it turns (a scale through its edge, on the native driver) when it changes side; still without motion. */
function Card({
  index,
  picture,
  up,
  found,
  columns,
  size,
  onFlip,
}: Readonly<{
  index: number;
  picture: number;
  up: boolean;
  /** Its pair has been found: it stays open, with a light around it. */
  found: boolean;
  columns: number;
  size: number;
  onFlip: (card: number) => void;
}>) {
  const { t } = useI18n();
  const reduce = useReduceMotion();
  const turn = useRef(new Animated.Value(up ? 1 : 0)).current;
  const [face, setFace] = useState(up);
  useEffect(() => {
    if (reduce !== false) {
      turn.setValue(up ? 1 : 0);
      setFace(up);
      return;
    }
    const timing = { duration: beat.arrive, useNativeDriver: nativeDriver };
    Animated.timing(turn, { ...timing, toValue: up ? 1 : 0 }).start();
    // Seen from its edge, a card changes its face.
    const swap = setTimeout(() => setFace(up), beat.arrive / 2);
    return () => clearTimeout(swap);
  }, [up, reduce, turn]);
  const rotation = turn.interpolate({
    inputRange: [0, 0.5, 0.501, 1],
    outputRange: ["0deg", "90deg", "-90deg", "0deg"],
  });
  const card = CARDS[picture % CARDS.length] ?? CARDS[0];
  // The organizer's face for this picture (T-305b), named "Picture N"; the default card for the rest.
  const own = useGameArt().images.faces?.[picture];
  const pictureName = own === undefined ? t(card.name) : t("image.picture", { n: picture + 1 });
  const label = t("play.game.card", {
    n: index + 1,
    row: Math.trunc(index / columns) + 1,
    column: (index % columns) + 1,
    state: up ? t("play.game.faceUp", { picture: pictureName }) : t("play.game.faceDown"),
  });
  const box = { width: size, height: size };
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => onFlip(index)}>
      <Animated.View
        style={[
          s.card,
          box,
          found && s.found,
          { transform: [{ perspective: 420 }, { rotateY: rotation }] },
        ]}
      >
        {face ? (
          <GamePicture
            imageId={own}
            label={pictureName}
            size="small"
            style={[box, s.own]}
            fallback={<Art name={card.art} size={size} />}
          />
        ) : (
          <Art name="card-back" size={size} />
        )}
      </Animated.View>
    </Pressable>
  );
}

/**
 * Memory match on its server-issued round (T-305): the board from the seed, laid out left to right in both languages
 * (ADR-215), every flip through the replay's own gate; a mismatch shows both cards for 700 ms, during which the gate
 * takes no flip. Ends when every pair is found or the time runs out.
 */
export function MemoryGame({
  seed,
  params,
  room,
  onFinish,
}: Readonly<{
  seed: number;
  params: MemoryParams;
  room: Room;
  onFinish: (finished: Finished) => void;
}>) {
  const { t, language } = useI18n();
  const round = useRound(memoryMatchV1, seed, params);
  const [mismatch, setMismatch] = useState<readonly number[] | null>(null);
  const ended = useRef(false);
  const end = () => {
    if (!ended.current) {
      ended.current = true;
      onFinish({
        inputs: [...round.inputs.current],
        claimed: memoryMatchV1.resultOf(round.current.current),
      });
    }
  };
  const left = useTimeLeft(params.timeLimitSeconds, round.elapsed, end);
  useEffect(() => round.begin(), [round.begin]);

  const flip = (card: number) => {
    const before = round.current.current;
    if (ended.current || !round.tap((at) => ({ t: at, card }))) {
      return;
    }
    const after = round.current.current;
    if (before.open === null) {
      return;
    }
    if (after.found > before.found) {
      haptic(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
    } else {
      setMismatch([before.open, card]);
      setTimeout(() => setMismatch(null), MISMATCH_MS);
    }
    if (after.found === params.pairs) {
      end();
    }
  };

  const rows = Math.ceil((params.pairs * 2) / params.columns);
  const size =
    Math.floor(Math.min(Math.min(room.width, WIDEST) / params.columns, room.height / rows)) - GAP;
  return (
    <>
      <GameStatus
        secondsLeft={left}
        reached={t("play.game.moves", { moves: formatNumber(round.state.moves, language) })}
      />
      <InRoom>
        <Directed direction="ltr" style={[s.board, { width: (size + GAP) * params.columns }]}>
          {round.state.deck.map((picture, index) => (
            <Card
              key={index}
              index={index}
              picture={picture}
              up={faceUp(round.state, index, mismatch)}
              found={round.state.matched[index] === true}
              columns={params.columns}
              size={size}
              onFlip={flip}
            />
          ))}
        </Directed>
      </InRoom>
    </>
  );
}

const s = StyleSheet.create({
  board: {
    alignSelf: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: GAP,
  },
  card: { borderRadius: 14, boxShadow: "0 4px 9px #6B451426" },
  found: { boxShadow: "0 0 0 2px #E8BC70, 0 0 14px #E8BC7099" },
  own: { borderRadius: 14, borderWidth: 3, borderColor: c.gold, backgroundColor: c.ivory },
});
