import { WORD_LENGTH } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { KEY_ROWS } from "#src/daily/keyboard.ts";
import { boardFor, boardHeight, keysHeight } from "#src/daily/word-board.ts";

/** The page under the header (72) and the phone's own edges. */
const ROOMS = [
  ["an iPhone SE of 2016", { width: 320, height: 568 - 20 - 72 }],
  ["the smallest Android phone", { width: 320, height: 640 - 72 }],
  ["an iPhone SE of 2022", { width: 375, height: 667 - 20 - 72 }],
  ["a usual phone", { width: 390, height: 844 - 47 - 72 - 34 }],
  ["a large phone", { width: 430, height: 932 - 59 - 72 - 34 }],
  ["a tablet", { width: 820, height: 1180 - 24 - 72 - 20 }],
] as const;
const ALL = ROOMS.flatMap(([name, room]) =>
  (["ar", "en"] as const).map((language) => ({ name, room, language })),
);

describe("the board of the daily word", () => {
  it.each(ALL)("is seen whole with its $language keys on $name", ({ room, language }) => {
    const keys = KEY_ROWS[language];
    const board = boardFor(room, keys);
    const used = boardHeight(board) + board.between + keysHeight(board, keys.length);
    expect(used).toBeLessThanOrEqual(room.height);
    const across = board.cell * WORD_LENGTH + board.gap * (WORD_LENGTH - 1) + board.rim * 2;
    expect(across).toBeLessThanOrEqual(room.width - 32);
  });

  it.each(ALL)("has $language keys a thumb can hit on $name", ({ room, language }) => {
    const { key, end } = boardFor(room, KEY_ROWS[language]);
    // The key itself is 5 lower and 4 narrower than the place it takes a touch in.
    expect(key.height - 5).toBeGreaterThanOrEqual(44);
    expect(key.width).toBeGreaterThanOrEqual(31);
    expect(end).toBeGreaterThanOrEqual(44);
    for (const row of KEY_ROWS[language]) {
      expect(row.length * key.width).toBeLessThanOrEqual(room.width);
    }
  });

  it("fills its last row from side to side with Enter and Delete at the ends", () => {
    for (const { room, language } of ALL) {
      const keys = KEY_ROWS[language];
      const { key, end } = boardFor(room, keys);
      const most = Math.max(...keys.map((row) => row.length));
      const last = keys[keys.length - 1]?.length ?? 0;
      expect(last * key.width + end * 2).toBe(most * key.width);
    }
  });

  it("has letters that are read at a glance", () => {
    for (const { room, language } of ALL) {
      expect(boardFor(room, KEY_ROWS[language]).cell).toBeGreaterThanOrEqual(36);
    }
    expect(boardFor(ROOMS[0][1], KEY_ROWS.en).cell).toBeGreaterThanOrEqual(44);
  });

  it("does not grow without end on a large screen", () => {
    const { cell, key } = boardFor({ width: 1600, height: 1400 }, KEY_ROWS.en);
    expect(cell).toBe(62);
    expect(key).toEqual({ width: 47, height: 60 });
  });

  it("keeps a letter's least size where nothing fits, and the page scrolls", () => {
    expect(boardFor({ width: 640, height: 260 }, KEY_ROWS.ar).cell).toBe(30);
  });
});
