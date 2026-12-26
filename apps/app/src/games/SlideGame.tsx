import { EXPEDITION as c, formatNumber, slidePuzzleV1, type SlideParams } from "@questify/shared";
import * as Haptics from "#src/platform/haptics.ts";
import { useEffect, useRef } from "react";
import { Animated, Image, Pressable, StyleSheet, View } from "react-native";
import { ART, type ArtName } from "#src/art/registry.ts";
import { AppText } from "#src/components/AppText.tsx";
import { useReduceMotion } from "#src/motion/settings.ts";
import { beat, nativeDriver } from "#src/motion/timing.ts";
import { GameStatus, useTimeLeft } from "#src/games/GameStatus.tsx";
import { GamePicture, useGameArt } from "#src/games/art.tsx";
import { InRoom, type Room } from "#src/games/room.tsx";
import { useRound, type Finished } from "#src/games/round.ts";
import { Directed } from "#src/i18n/Directed.tsx";
import { useI18n } from "#src/i18n/provider.tsx";

/** The default puzzle pictures (ADR-215), chosen by the seed when the organizer gave none (T-305b). */
const PICTURES = [
  "puzzle-caravan",
  "puzzle-oasis",
  "puzzle-town",
] as const satisfies readonly ArtName[];

const WIDEST = 480;

/** The wood around the tiles. */
const FRAME = 8;

const haptic = (run: () => Promise<void>) => void run().catch(() => undefined);

/** Where a tile sits now: its row and column on the board. */
const placeOf = (board: readonly number[], tile: number, size: number) => {
  const position = board.indexOf(tile);
  return { row: Math.trunc(position / size), column: position % size };
};

/**
 * One tile: its part of the picture (cut from where the tile belongs) and its number, sliding to where it sits now
 * with a transform on the native driver; it jumps without motion.
 */
function Tile({
  tile,
  board,
  size,
  cell,
  picture,
  onSlide,
}: Readonly<{
  tile: number;
  board: readonly number[];
  size: number;
  cell: number;
  picture: number;
  onSlide: (tile: number) => void;
}>) {
  const { t, language } = useI18n();
  const reduce = useReduceMotion();
  const now = placeOf(board, tile, size);
  const offset = useRef(new Animated.ValueXY({ x: now.column * cell, y: now.row * cell })).current;
  useEffect(() => {
    const to = { x: now.column * cell, y: now.row * cell };
    if (reduce !== false) {
      offset.setValue(to);
      return;
    }
    const timing = { duration: beat.press, useNativeDriver: nativeDriver };
    Animated.timing(offset, { ...timing, toValue: to }).start();
  }, [now.column, now.row, cell, reduce, offset]);
  const home = { row: Math.trunc((tile - 1) / size), column: (tile - 1) % size };
  const own = useGameArt().images.picture;
  const whole = {
    position: "absolute" as const,
    width: cell * size,
    height: cell * size,
    left: -home.column * cell,
    top: -home.row * cell,
  };
  return (
    <Animated.View
      style={[s.tile, { width: cell, height: cell, transform: offset.getTranslateTransform() }]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("play.game.tile", {
          n: tile,
          row: now.row + 1,
          column: now.column + 1,
        })}
        onPress={() => onSlide(tile)}
        style={s.press}
      >
        {/* The organizer's picture (T-305b) is cut the same way; the seed's default stands in for it. */}
        <GamePicture
          imageId={own}
          label={t("image.puzzle")}
          style={whole}
          resizeMode="cover"
          fallback={<Image source={ART[PICTURES[picture] ?? PICTURES[0]]} style={whole} />}
        />
        <View style={s.badge}>
          <AppText variant="label" maxFontSizeMultiplier={1.3} style={s.number}>
            {formatNumber(tile, language)}
          </AppText>
        </View>
      </Pressable>
    </Animated.View>
  );
}

/**
 * The slide puzzle on its server-issued round (T-305): the shuffle from the seed, one tile per tap, every tap through
 * the replay's own gate (only a tile next to the gap moves). The board never mirrors (ADR-215). Ends when the picture
 * is whole or the time runs out.
 */
export function SlideGame({
  seed,
  params,
  room,
  onFinish,
}: Readonly<{
  seed: number;
  params: SlideParams;
  room: Room;
  onFinish: (finished: Finished) => void;
}>) {
  const { t, language } = useI18n();
  const round = useRound(slidePuzzleV1, seed, params);
  const ended = useRef(false);
  const end = () => {
    if (!ended.current) {
      ended.current = true;
      onFinish({
        inputs: [...round.inputs.current],
        claimed: slidePuzzleV1.resultOf(round.current.current),
      });
    }
  };
  const left = useTimeLeft(params.timeLimitSeconds, round.elapsed, end);
  useEffect(() => round.begin(), [round.begin]);

  const slide = (tile: number) => {
    if (ended.current || !round.tap((at) => ({ t: at, tile }))) {
      return;
    }
    haptic(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
    if (round.current.current.solved) {
      haptic(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
      end();
    }
  };

  const cell = Math.floor((Math.min(room.width, room.height, WIDEST) - 2 * FRAME) / params.size);
  const side = cell * params.size;
  const tiles = round.state.board.filter((tile) => tile > 0).sort((a, b) => a - b);
  return (
    <>
      <GameStatus
        secondsLeft={left}
        reached={t("play.game.moves", { moves: formatNumber(round.state.moves, language) })}
      />
      <InRoom>
        <Directed direction="ltr" style={s.board}>
          <View style={[s.field, { width: side, height: side }]}>
            {tiles.map((tile) => (
              <Tile
                key={tile}
                tile={tile}
                board={round.state.board}
                size={params.size}
                cell={cell}
                picture={round.state.picture}
                onSlide={slide}
              />
            ))}
          </View>
        </Directed>
      </InRoom>
    </>
  );
}

const s = StyleSheet.create({
  board: {
    alignSelf: "center",
    padding: FRAME,
    borderRadius: 18,
    backgroundColor: c.leather,
    boxShadow: "inset 0 0 0 2px #E8BC70, 0 8px 20px #6B451433",
  },
  field: { overflow: "hidden", borderRadius: 11, backgroundColor: "#4A2F16" },
  tile: { position: "absolute", overflow: "hidden", borderWidth: 1, borderColor: "#FFF3DA" },
  press: { flex: 1 },
  badge: {
    position: "absolute",
    top: 4,
    left: 4,
    minWidth: 24,
    alignItems: "center",
    paddingHorizontal: 5,
    borderRadius: 12,
    backgroundColor: "#FFF9EFE0",
  },
  number: { fontSize: 13, lineHeight: 22 },
});
