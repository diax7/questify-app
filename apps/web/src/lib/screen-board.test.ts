import { describe, expect, it } from "vitest";
import type { RankingRow } from "#src/lib/big-screen.ts";
import { CHANGE_MS, MOMENT_MIN_MS, nextBoard, type Board } from "#src/lib/screen-board.ts";

/** The ranking rows of these usernames, first place first. */
const rowsOf = (...usernames: readonly string[]): readonly RankingRow[] =>
  usernames.map((username, index) => ({
    place: index + 1,
    username,
    fullName: null,
    avatar: "fox",
    frame: null,
    score: 1000 - index * 10,
  }));

const boardAfter = (before: Board | null, now: number, ...usernames: readonly string[]): Board =>
  nextBoard(before, rowsOf(...usernames), now);

const marksOf = (board: Board) =>
  Object.fromEntries(Object.entries(board.marks).map(([name, one]) => [name, one.mark]));

describe("what changed on the ranking (ADR-855)", () => {
  it("marks nothing and says nothing on the first answer, or when an empty board fills up", () => {
    const first = boardAfter(null, 0, "sara", "omar");
    expect(first).toMatchObject({ marks: {}, moment: null });
    expect(boardAfter(boardAfter(null, 0), 3000, "sara", "omar")).toMatchObject({
      marks: {},
      moment: null,
    });
  });

  it("marks who climbed and who fell, and a new name as a climb", () => {
    const before = boardAfter(null, 0, "sara", "omar", "noor", "zain");
    expect(marksOf(boardAfter(before, 3000, "sara", "noor", "omar", "huda"))).toEqual({
      noor: "up",
      omar: "down",
      huda: "up",
    });
  });

  it("keeps a mark for twenty seconds and then drops it", () => {
    const moved = boardAfter(boardAfter(null, 0, "sara", "omar"), 1000, "omar", "sara");
    const later = boardAfter(moved, 1000 + CHANGE_MS - 1, "omar", "sara");
    expect(marksOf(later)).toEqual({ omar: "up", sara: "down" });
    expect(marksOf(boardAfter(later, 1000 + CHANGE_MS, "omar", "sara"))).toEqual({});
  });

  it("turns a mark round when the player moves back", () => {
    const moved = boardAfter(boardAfter(null, 0, "sara", "omar"), 1000, "omar", "sara");
    expect(marksOf(boardAfter(moved, 4000, "sara", "omar"))).toEqual({ sara: "up", omar: "down" });
  });

  it("holds no more marks than there are rows, however long it runs", () => {
    let board = boardAfter(null, 0, "p0", "p1", "p2");
    for (let round = 1; round < 500; round += 1) {
      board = boardAfter(board, round * 3000, `p${round}`, `p${round + 1}`, `p${round + 2}`);
      expect(Object.keys(board.marks).length).toBeLessThanOrEqual(3);
    }
  });
});

describe("the live line", () => {
  const before = boardAfter(null, 0, "sara", "omar", "noor", "zain", "huda");

  it("says who took the lead before anything else", () => {
    expect(boardAfter(before, 3000, "omar", "sara", "huda", "noor", "new").moment).toMatchObject({
      kind: "leads",
      username: "omar",
      place: 1,
    });
  });

  it("then a new name on the board, then the longest climb with its new place", () => {
    expect(boardAfter(before, 3000, "sara", "omar", "noor", "new", "huda").moment).toMatchObject({
      kind: "top",
      username: "new",
    });
    expect(boardAfter(before, 3000, "sara", "huda", "omar", "noor", "zain").moment).toMatchObject({
      kind: "climb",
      username: "huda",
      place: 2,
    });
  });

  it("says nothing when nobody gained a place", () => {
    expect(boardAfter(before, 3000, "sara", "omar", "noor", "zain", "huda").moment).toBeNull();
  });

  it("stays up while it is true, for twenty seconds, and goes the moment it is not", () => {
    const climb = boardAfter(before, 3000, "sara", "huda", "omar", "noor", "zain");
    const same = ["sara", "huda", "omar", "noor", "zain"] as const;
    expect(boardAfter(climb, 6000, ...same).moment).toMatchObject({ username: "huda" });
    expect(boardAfter(climb, 3000 + CHANGE_MS, ...same).moment).toBeNull();
    const fell = boardAfter(climb, 6000, "sara", "omar", "huda", "noor", "zain").moment;
    expect(fell).toMatchObject({ kind: "climb", username: "omar", place: 2 });
  });

  it("gives a hall time to read a sentence, but never holds back a new leader", () => {
    const climb = boardAfter(before, 3000, "sara", "huda", "omar", "noor", "zain");
    const lesser = ["sara", "huda", "omar", "zain", "noor"] as const;
    expect(boardAfter(climb, 6000, ...lesser).moment).toMatchObject({ username: "huda" });
    expect(boardAfter(climb, 3000 + MOMENT_MIN_MS, ...lesser).moment).toMatchObject({
      username: "zain",
    });
    expect(boardAfter(climb, 4000, "huda", "sara", "omar", "noor", "zain").moment).toMatchObject({
      kind: "leads",
      username: "huda",
    });
  });
});
