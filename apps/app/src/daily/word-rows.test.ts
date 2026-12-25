import { createTranslator, MESSAGES, type DailyWordGame } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { rowAloud, rowsOf } from "#src/daily/word-rows.ts";

const translate = createTranslator(MESSAGES);
const en = (key: Parameters<typeof translate>[0], params?: Record<string, string | number>) =>
  translate(key, "en", params);

const game = (play: DailyWordGame["play"]): DailyWordGame => ({
  period: { startsOn: "2026-10-27", endsOn: "2026-10-27" },
  length: 5,
  languages: ["en"],
  words: [{ language: "en", id: 1 }],
  play,
});
const played = (finished: NonNullable<DailyWordGame["play"]>["finished"]) =>
  game({
    language: "en",
    wordId: 1,
    guesses: [{ guess: "crane", marks: "20100" }],
    finished,
  });

describe("the rows of the board", () => {
  it("are six, and the first takes the letters of a new game", () => {
    const rows = rowsOf(game(null), ["s", "l"]);
    expect(rows).toHaveLength(6);
    expect(rows[0]).toEqual({ letters: ["s", "l"], marks: null, now: true });
    expect(rows.slice(1).every(({ letters, now }) => letters.length === 0 && !now)).toBe(true);
  });

  it("keep each guess with its marks and type on under the last one", () => {
    const rows = rowsOf(played(null), ["s"]);
    expect(rows[0]).toEqual({ letters: [..."crane"], marks: [2, 0, 1, 0, 0], now: false });
    expect(rows[1]).toEqual({ letters: ["s"], marks: null, now: true });
  });

  it("take no more letters once the game is over", () => {
    const rows = rowsOf(played({ solved: true, attempts: 1, xp: 50, word: "crane" }), ["s"]);
    expect(rows.some(({ now }) => now)).toBe(false);
    expect(rows[1]?.letters).toEqual([]);
  });
});

describe("a row read aloud", () => {
  it("says which try it is and where each letter belongs", () => {
    const [first, second] = rowsOf(played(null), ["s"]);
    if (first === undefined || second === undefined) throw new Error("no rows");
    expect(rowAloud(first, 0, "en", en)).toBe(
      "Try 1 of 6. C, right place. R, not in the word. A, in the word, other place. N, not in the word. E, not in the word",
    );
    expect(rowAloud(second, 1, "en", en)).toBe("Try 2 of 6. S");
    expect(rowAloud({ letters: [], marks: null, now: true }, 2, "en", en)).toBe(
      "Try 3 of 6. Empty",
    );
  });
});
