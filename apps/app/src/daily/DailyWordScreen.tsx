import type { DailyLanguage, DailyWordGame, LocalizedText } from "@questify/shared";
import { useEffect, useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { usePlayer } from "#src/auth/player.tsx";
import { gameTitle, noticeText, wayOn, type WayOn } from "#src/daily/daily-lines.ts";
import { keyMarks, wordLanguage } from "#src/daily/daily-state.ts";
import { refusesWord } from "#src/daily/daily-flow.ts";
import { DailyResult } from "#src/daily/DailyResult.tsx";
import { GamePage, NoGame } from "#src/daily/GamePage.tsx";
import { useEnding, useOwnDaily, type DailyRead, type Ending } from "#src/daily/use-daily.ts";
import { useGuessing, type Guessing } from "#src/daily/use-guessing.ts";
import { boardHeight, type WordBoard } from "#src/daily/word-board.ts";
import { rowAloud, rowsOf } from "#src/daily/word-rows.ts";
import { TURNING, WordGrid } from "#src/daily/WordGrid.tsx";
import { WordKeys } from "#src/daily/WordKeys.tsx";
import { WordOutline, WordRoom } from "#src/daily/WordRoom.tsx";
import { WordHeard, WordLanguage, WordMarks, WordNotice } from "#src/daily/WordTools.tsx";
import { usePause } from "#src/home/use-home-config.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { Enter } from "#src/motion/Enter.tsx";
import { useReduceMotion } from "#src/motion/settings.ts";
import * as Haptics from "#src/platform/haptics.ts";
import { sounds } from "#src/platform/sound.ts";
import { ProfileGate } from "#src/questify/ProfileGate.tsx";
import { useAloud } from "#src/souk/aloud.ts";

const FIRST_STRONG_ISOLATE = 0x2068;
const POP_ISOLATE = 0x2069;

/** Keeps the order of an Arabic word in an English line, and the other way round. */
const isolated = (text: string): string =>
  `${String.fromCodePoint(FIRST_STRONG_ISOLATE)}${text}${String.fromCodePoint(POP_ISOLATE)}`;

type Finished = NonNullable<NonNullable<DailyWordGame["play"]>["finished"]>;

/**
 * How many guesses have been seen, the one whose letters turn over now, and the last one that has turned before the
 * player's eyes. One from before is simply there.
 */
function useTurning(count: number) {
  const moves = useReduceMotion() === false;
  const [{ seen, turned }, setSeen] = useState({ seen: count, turned: null as number | null });
  const turns = moves && count > seen;
  useEffect(() => {
    if (count === seen) return;
    const see = () => setSeen({ seen: count, turned: count > seen ? count - 1 : null });
    if (!turns) {
      see();
      return;
    }
    sounds.cue("turn");
    const timer = setTimeout(see, TURNING);
    return () => clearTimeout(timer);
  }, [count, seen, turns]);
  return { seen: Math.min(seen, count), turning: turns ? count - 1 : null, turned };
}

/** The word was found, or was not taken: heard and felt as well. */
function useFeel(found: boolean, refusals: number) {
  useEffect(() => {
    if (!found) return;
    sounds.cue("win");
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
  }, [found]);
  useEffect(() => {
    if (refusals === 0) return;
    sounds.cue("warn");
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
  }, [refusals]);
}

/** Where the words of a refusal lie: under the row they are about, and over the last one, which has no room below. */
function noticePlace(board: WordBoard, row: number) {
  const { cell, gap, rim } = board;
  const top = rim + row * (cell + gap);
  return row < 5 ? { top: top + cell + 4 } : { bottom: boardHeight(board) - top + 4 };
}

/** At the open row: why its word was not taken, and else, while play is paused, why none can be. */
function Refusal({
  guessing: { notice, refusals },
  pause,
  board,
  row,
}: Readonly<{ guessing: Guessing; pause: LocalizedText | null; board: WordBoard; row: number }>) {
  const { t, language } = useI18n();
  const refused = notice === null ? null : noticeText(notice, language, t);
  const paused = pause?.[language] ?? null;
  const text = refused ?? paused;
  useAloud(paused);
  useAloud(refused);
  return (
    // The box is there before its words are, so a screen reader reads them when they come.
    <View pointerEvents="none" style={[s.notice, noticePlace(board, row)]}>
      {text === null ? null : (
        <Enter key={refusals} rise={6} style={s.said}>
          <WordNotice text={text} paused={typeof notice !== "string"} />
        </Enter>
      )}
    </View>
  );
}

function WordEnd({
  finished,
  ...end
}: Readonly<{ finished: Finished; endsOn: string; on: WayOn; ending: Ending }>) {
  const { t } = useI18n();
  const { solved, xp } = finished;
  return (
    <View style={s.end}>
      <DailyResult
        kind="word"
        title={
          solved
            ? t("daily.word.solvedTitle")
            : t("daily.word.revealed", { word: isolated(finished.word.toUpperCase()) })
        }
        xp={xp}
        {...end}
      />
    </View>
  );
}

type Table = Readonly<{
  word: DailyWordGame;
  language: DailyLanguage;
  guessing: Guessing;
  /** Why no word can be played now, in Questify's own words. */
  pause: LocalizedText | null;
  /** Where the page leads once the game is over. */
  on: WayOn;
}>;

const playOf = ({ play }: DailyWordGame) => ({
  guesses: play?.guesses ?? [],
  finished: play?.finished ?? null,
});

/** A guess that has turned over is read out with what the server said about it. How the game ended is said by its card. */
function useTurnedAloud({ word, language }: Table, turned: number | null): string | null {
  const { t } = useI18n();
  const at = playOf(word).finished === null ? turned : null;
  const row = at === null ? undefined : rowsOf(word, [])[at];
  const words = row === undefined ? null : rowAloud(row, at ?? 0, language, t);
  useAloud(words);
  return words;
}

/** Where the game is: what has been played and seen of it, and how it ends once the last letters have turned. */
function useCourse(table: Table) {
  const { word, guessing } = table;
  const { guesses, finished } = playOf(word);
  const { seen, turning, turned } = useTurning(guesses.length);
  const heard = useTurnedAloud(table, turned);
  const ending = useEnding(word.period.startsOn, finished !== null, guessing.levelUp);
  const end = turning === null && seen === guesses.length ? finished : null;
  const solved = end?.solved === true;
  useFeel(solved && ending.fresh, guessing.refusals);
  return { guesses, seen, turning, heard, ending, end, won: solved ? guesses.length - 1 : null };
}

/** The board and its keys, or how it ended, in the room the page has. */
function WordTable(table: Table) {
  const { word, language, guessing, on } = table;
  const { guesses, seen, turning, heard, ending, end, won } = useCourse(table);
  const pause = word.play?.finished ? null : table.pause;
  const { typed, notice, refusals, busy, onLetter, onDelete, onEnter } = guessing;
  return (
    <>
      <WordRoom
        language={language}
        board={(board) => (
          <WordGrid
            rows={rowsOf(word, typed)}
            fresh={ending.fresh}
            refused={refusesWord(notice)}
            {...{ turning, won, language, board, refusals, busy }}
          >
            <Refusal {...{ guessing, pause, board }} row={Math.min(guesses.length, 5)} />
          </WordGrid>
        )}
        below={(board) =>
          end === null ? (
            <WordKeys
              marks={keyMarks(guesses.slice(0, seen))}
              full={typed.length === word.length}
              {...{ language, board, busy, onLetter, onDelete, onEnter }}
            />
          ) : (
            <WordEnd finished={end} endsOn={word.period.endsOn} {...{ on, ending }} />
          )
        }
      />
      <WordHeard words={heard} />
    </>
  );
}

/** What the header offers: the word's language before the first guess, then what the faces of the letters mean. */
function useAction(
  { word, language, guessing }: Table,
  onPick: (language: DailyLanguage) => void,
): ReactNode {
  const { t } = useI18n();
  if (word.play !== null) {
    if (word.play.finished !== null) return undefined;
    return <WordMarks title={gameTitle("word", word.period, t)} language={language} />;
  }
  return word.languages.length < 2 ? undefined : (
    <WordLanguage
      languages={word.languages}
      chosen={language}
      onPick={(next) => {
        guessing.clear();
        onPick(next);
      }}
    />
  );
}

function WordPlay({
  onPick,
  read,
  ...played
}: Readonly<{
  read: DailyRead;
  word: DailyWordGame;
  language: DailyLanguage;
  onPick: (language: DailyLanguage) => void;
}>) {
  const { t } = useI18n();
  const guessing = useGuessing(read, played.word, played.language);
  const table = { ...played, guessing, pause: usePause(), on: wayOn("word", read.daily, t) };
  return (
    <GamePage kind="word" period={played.word.period} action={useAction(table, onPick)}>
      <WordTable {...table} />
    </GamePage>
  );
}

function Word() {
  const { language: appLanguage } = useI18n();
  const [picked, setPicked] = useState<DailyLanguage | null>(null);
  const read = useOwnDaily();
  const word = read.daily?.word ?? null;
  const language = word === null ? null : wordLanguage(word, picked ?? appLanguage);
  if (word === null || language === null) {
    return (
      <GamePage kind="word">
        <NoGame kind="word" read={read} outline={<WordOutline />} />
      </GamePage>
    );
  }
  return <WordPlay read={read} word={word} language={language} onPick={setPicked} />;
}

/**
 * The daily word (T-406b, FR-1810): six tries at a five-letter word with the app's own keys, all of it on one screen
 * (PG-21). The board and the keys follow the word's language. A guess turns over letter by letter to what the server said,
 * and nothing counts down (ADR-300).
 */
export function DailyWordScreen() {
  const { state } = usePlayer();
  const me = state.status === "signed_in" ? state.me : undefined;
  return me === undefined ? (
    <GamePage kind="word">
      <ProfileGate outline={<WordOutline />} />
    </GamePage>
  ) : (
    <Word key={me.id} />
  );
}

const s = StyleSheet.create({
  end: { flex: 1, justifyContent: "center", paddingHorizontal: 12, paddingBottom: 4 },
  notice: { position: "absolute", start: 0, end: 0, alignItems: "center" },
  // Set here, where the board's width is known: the words then use all of it before they take a second line.
  said: { maxWidth: "94%" },
});
