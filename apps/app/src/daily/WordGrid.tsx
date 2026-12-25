import { EXPEDITION as c, WORD_LENGTH, type DailyLanguage } from "@questify/shared";
import { useEffect, useState, type ReactNode } from "react";
import { Animated, StyleSheet, View } from "react-native";
import { ART } from "#src/art/registry.ts";
import type { Mark } from "#src/daily/daily-state.ts";
import { gridDirection } from "#src/daily/keyboard.ts";
import { LetterTile } from "#src/daily/LetterTile.tsx";
import type { WordBoard } from "#src/daily/word-board.ts";
import { rowAloud, type GuessRow } from "#src/daily/word-rows.ts";
import { Directed } from "#src/i18n/Directed.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { useSwing } from "#src/motion/Breathe.tsx";
import { useReduceMotion } from "#src/motion/settings.ts";
import { beat, ease, nativeDriver } from "#src/motion/timing.ts";

/** One letter turns after the other, so the word is read as it opens. */
const AFTER = beat.wait;
/** From the first letter's start until the last one lies still. */
export const TURNING = AFTER * (WORD_LENGTH - 1) + beat.reveal;

type Run = Readonly<{ duration: number; delay?: number; easing?: (value: number) => number }>;

/** Goes from 0 to 1 once when `on` turns true, or when the thing appears with it; it lies at 1 otherwise. */
function useRun(on: boolean, { duration, delay = 0, easing = ease.inOut }: Run): Animated.Value {
  const moves = useReduceMotion() === false && on;
  const [value] = useState(() => new Animated.Value(moves ? 0 : 1));
  useEffect(() => {
    value.setValue(moves ? 0 : 1);
    if (!moves) return;
    const run = Animated.timing(value, {
      toValue: 1,
      duration,
      delay,
      easing,
      useNativeDriver: nativeDriver,
      isInteraction: false,
    });
    run.start();
    return () => run.stop();
  }, [moves, duration, delay, easing, value]);
  return value;
}

const HALVES = [0, 0.499, 0.5, 1];
const AWAY = { opacity: [1, 1, 0, 0], turned: ["0deg", "90deg", "90deg", "90deg"] };
const HERE = { opacity: [0, 0, 1, 1], turned: ["-90deg", "-90deg", "-90deg", "0deg"] };

/** Turns over like a tile: the plain face goes up and away, and what the server said comes up behind it. */
function Turned({ at, front, back }: Readonly<{ at: number; front: ReactNode; back: ReactNode }>) {
  const turn = useRun(true, { duration: beat.reveal, delay: at * AFTER });
  const side = ({ opacity, turned }: typeof AWAY) => ({
    opacity: turn.interpolate({ inputRange: HALVES, outputRange: opacity }),
    transform: [
      { perspective: 420 },
      { rotateX: turn.interpolate({ inputRange: HALVES, outputRange: turned }) },
    ],
  });
  return (
    <View>
      <Animated.View style={side(AWAY)}>{front}</Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, side(HERE)]}>{back}</Animated.View>
    </View>
  );
}

/** A letter laid into its cell by a finger: it is there at once and settles. */
function Placed({ children }: Readonly<{ children: ReactNode }>) {
  const lands = useRun(true, { duration: beat.wait, easing: ease.settle });
  const scale = lands.interpolate({ inputRange: [0, 1], outputRange: [0.84, 1] });
  return <Animated.View style={{ transform: [{ scale }] }}>{children}</Animated.View>;
}

/** The word was found: its letters jump one after the other. */
function Jump({ on, at, children }: Readonly<{ on: boolean; at: number; children: ReactNode }>) {
  const jump = useRun(on, { duration: beat.count, delay: at * beat.stagger * 2, easing: ease.out });
  const translateY = jump.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, -10, 0] });
  return <Animated.View style={{ transform: [{ translateY }] }}>{children}</Animated.View>;
}

type RowLook = Readonly<{
  /** Its letters are turning over now. */
  turns: boolean;
  /** It holds the word that was looked for. */
  won: boolean;
  /** Its word was not taken, and no letter of it has changed since. */
  refused: boolean;
  /** The game ends before the player's eyes; one that was over before stands still. */
  fresh: boolean;
}>;

function Letter({
  row,
  at,
  size,
  language,
  turns,
  won,
  refused,
  fresh,
}: RowLook & Readonly<{ row: GuessRow; at: number; size: number; language: DailyLanguage }>) {
  const letter = row.letters[at];
  if (letter === undefined) return null;
  const rim = won ? "found" : refused ? "refused" : undefined;
  const face = (look: "typed" | Mark) => <LetterTile {...{ letter, language, look, size, rim }} />;
  const mark = row.marks?.[at];
  if (mark === undefined) return <Placed>{face("typed")}</Placed>;
  return (
    <Jump on={won && fresh} at={at}>
      {turns ? <Turned at={at} front={face("typed")} back={face(mark)} /> : face(mark)}
    </Jump>
  );
}

/** The light behind the word that was found: on the wood, under all the letters. */
function Glow({ board, row }: Readonly<{ board: WordBoard; row: number }>) {
  const comes = useRun(true, { duration: beat.reveal, easing: ease.out });
  const swing = useSwing(true);
  const { cell, gap, rim } = board;
  const wide = cell * WORD_LENGTH + gap * (WORD_LENGTH - 1);
  return (
    <Animated.Image
      accessible={false}
      importantForAccessibility="no"
      source={ART["light-lantern"]}
      resizeMode="stretch"
      fadeDuration={0}
      style={{
        position: "absolute",
        start: rim - wide * 0.25,
        top: rim + (cell + gap) * row - cell * 1.6,
        width: wide * 1.5,
        height: cell * 4.2,
        opacity: Animated.multiply(
          comes,
          swing.interpolate({ inputRange: [0, 1], outputRange: [0.75, 1] }),
        ),
      }}
    />
  );
}

/** The row shakes its head each time its word is not taken. */
function useShake(refusals: number) {
  const moves = useReduceMotion() === false;
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (refusals === 0 || !moves) return;
    value.setValue(0);
    const run = Animated.timing(value, {
      toValue: 1,
      duration: beat.arrive * 1.5,
      easing: ease.even,
      useNativeDriver: nativeDriver,
      isInteraction: false,
    });
    run.start();
    return () => run.stop();
  }, [refusals, moves, value]);
  return value.interpolate({
    inputRange: [0, 0.15, 0.4, 0.65, 0.85, 1],
    outputRange: [0, -7, 7, -5, 3, 0],
  });
}

type LineProps = RowLook &
  Readonly<{
    row: GuessRow;
    index: number;
    language: DailyLanguage;
    board: WordBoard;
    refusals: number;
    busy: boolean;
  }>;

function Line({ row, index, language, board, refusals, busy, ...look }: LineProps) {
  const { t } = useI18n();
  const translateX = useShake(row.now ? refusals : 0);
  // Sent and not answered yet: the word waits, and it can be seen.
  const waits = useSwing(row.now && busy, beat.count);
  const { cell, gap } = board;
  const hole = { width: cell, height: cell, borderRadius: Math.round(cell * 0.2) };
  return (
    <Animated.View
      accessible
      accessibilityRole="image"
      accessibilityLabel={rowAloud(row, index, language, t)}
      style={{
        opacity: waits.interpolate({ inputRange: [0, 1], outputRange: [1, 0.6] }),
        transform: [{ translateX }],
      }}
    >
      <Directed direction={gridDirection(language)} style={[s.row, { gap }]}>
        {Array.from({ length: WORD_LENGTH }, (_, at) => (
          <View
            key={at}
            style={[s.hole, hole, row.now && s.now, row.now && at === row.letters.length && s.next]}
          >
            <View style={s.in}>
              <Letter row={row} at={at} size={cell} language={language} {...look} />
            </View>
          </View>
        ))}
      </Directed>
    </Animated.View>
  );
}

/**
 * The board: six rows of five cells cut into walnut. The letters of a guess turn over one after another to what the server
 * said; a word that is not taken shakes, and the word that was found lights up.
 */
export function WordGrid({
  rows,
  turning,
  won,
  refused = false,
  children,
  ...line
}: Readonly<{
  rows: readonly GuessRow[];
  /** The row whose letters turn over now. */
  turning: number | null;
  /** The row with the word that was looked for, once its letters have been seen. */
  won: number | null;
  /** The word that stands in the open row was not taken. */
  refused?: boolean;
  fresh: boolean;
  language: DailyLanguage;
  board: WordBoard;
  refusals: number;
  busy: boolean;
  /** What lies over the board: why a word was not taken. */
  children?: ReactNode;
}>) {
  const { t } = useI18n();
  const { cell, gap, rim } = line.board;
  return (
    <View
      role="group"
      accessibilityLabel={t("daily.word.grid")}
      style={[s.board, { gap, padding: rim, borderRadius: rim + Math.round(cell * 0.2) }]}
    >
      {won === null ? null : <Glow board={line.board} row={won} />}
      {rows.map((row, index) => (
        <Line
          key={index}
          {...line}
          row={row}
          index={index}
          turns={index === turning}
          won={index === won}
          refused={refused && row.now}
        />
      ))}
      {children}
    </View>
  );
}

const s = StyleSheet.create({
  board: {
    alignSelf: "center",
    backgroundColor: c.walnut,
    borderWidth: 1.5,
    borderColor: c.edge,
    boxShadow:
      "inset 0 1px 0 #FFE7AE40, inset 0 -4px 8px #1B0F0580, 0 12px 28px #00000066, 0 2px 4px #00000066",
  },
  row: { flexDirection: "row" },
  hole: {
    borderWidth: 1,
    borderColor: "#2A1A0C",
    backgroundColor: "#3A2713",
    boxShadow: "inset 0 2px 5px #0F0803B3, 0 1px 0 #FFE7AE26",
  },
  now: { borderColor: "#C49A5C99" },
  next: { borderColor: c.gold, backgroundColor: "#4A3319" },
  // The letter covers its cell and the cell's fine edge.
  in: { position: "absolute", top: -1, start: -1 },
});
