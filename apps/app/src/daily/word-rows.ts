import type { DailyLanguage, DailyWordGame } from "@questify/shared";
import { marksOf, MAX_ATTEMPTS, type Mark } from "#src/daily/daily-state.ts";
import { tileLetter } from "#src/daily/keyboard.ts";
import { SIGNS } from "#src/daily/tiles.ts";
import type { Translate } from "#src/i18n/words.ts";

/** One row of the board: a guess with what the server said about it, the one being typed, or one that may still come. */
export type GuessRow = Readonly<{
  letters: readonly string[];
  marks: readonly Mark[] | null;
  /** The letters typed next go here. */
  now: boolean;
}>;

/** The board before there is a word: six rows, none of them being typed. */
export const NO_ROWS: readonly GuessRow[] = Array.from({ length: MAX_ATTEMPTS }, () => ({
  letters: [],
  marks: null,
  now: false,
}));

/** The six rows as they stand. Nothing is typed any more once the game is over. */
export function rowsOf(word: DailyWordGame, typed: readonly string[]): readonly GuessRow[] {
  const played = word.play?.guesses ?? [];
  const over = (word.play?.finished ?? null) !== null;
  return Array.from({ length: MAX_ATTEMPTS }, (_, index): GuessRow => {
    const guess = played[index];
    if (guess !== undefined) {
      return { letters: [...guess.guess], marks: marksOf(guess.marks), now: false };
    }
    const now = index === played.length && !over;
    return { letters: now ? typed : [], marks: null, now };
  });
}

/** A row in words: which try it is, then each letter with where it belongs. */
export function rowAloud(
  { letters, marks }: GuessRow,
  index: number,
  language: DailyLanguage,
  t: Translate,
): string {
  const words = letters.map((letter, at) => {
    const shown = tileLetter(language, letter);
    const mark = marks?.[at];
    return mark === undefined
      ? shown
      : t("daily.word.tile", { letter: shown, mark: t(SIGNS[mark].label) });
  });
  const what = words.length === 0 ? t("daily.word.tileEmpty") : words.join(". ");
  return `${t("daily.word.attempt", { attempt: index + 1, total: MAX_ATTEMPTS })}. ${what}`;
}
