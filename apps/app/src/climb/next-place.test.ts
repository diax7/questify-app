import { describe, expect, it } from "vitest";
import { widthOf } from "#src/climb/name-look.ts";
import { COIN, COIN_GAP, nextLook, nextPlace } from "#src/climb/next-place.ts";

const row = (rank: number, score: number | null, isMe = false) => ({ rank, score, isMe });

describe("nextPlace", () => {
  it("asks for one point more than the player before has: an equal score stands behind them", () => {
    const rows = [row(1, 300), row(2, 250), row(3, 165, true)];
    expect(nextPlace(rows, null)).toEqual({ place: 2, points: 86 });
    expect(nextPlace([row(6, 90), row(7, 90, true)], null)).toEqual({ place: 6, points: 1 });
  });

  it("has nothing to say to the first, to somebody without a place, and where only places are shown", () => {
    expect(nextPlace([row(1, 300, true), row(2, 10)], null)).toBeNull();
    expect(nextPlace([row(1, 300), row(2, 10)], null)).toBeNull();
    expect(nextPlace([row(1, null), row(2, null, true)], null)).toBeNull();
  });

  it("takes the score of a player the list does not show from the server, and says nothing without it", () => {
    const rows = [row(10, 120), row(37, 40, true)];
    expect(nextPlace(rows, null)).toBeNull();
    expect(nextPlace(rows, 55)).toEqual({ place: 36, points: 16 });
    expect(nextPlace([row(10, 120), row(11, 100, true)], null)).toEqual({
      place: 10,
      points: 21,
    });
  });

  it("waits for the next answer where the one before stands there with less", () => {
    expect(nextPlace([row(4, 80), row(5, 90, true)], null)).toBeNull();
  });
});

describe("nextLook", () => {
  const words = "86 to place 7";
  const wide = { width: 163, height: 47 };

  it("stands under the name in full letters, with the sign of the points", () => {
    expect(nextLook(words, "@noura", wide, 1)).toEqual({ size: 13, line: 16, coin: true });
  });

  it("gets smaller in a narrow row, then goes without the sign, but no digit is drawn under 12", () => {
    const all = widthOf(words) + COIN + COIN_GAP;
    const narrow = nextLook(words, "@noura", { width: all * 12.5, height: 47 }, 1);
    expect(narrow?.coin).toBe(true);
    expect(narrow?.size).toBeCloseTo(12.5);
    expect(nextLook(words, "@noura", { width: all * 11.9, height: 47 }, 1)?.coin).toBe(false);
    expect(nextLook(words, "@noura", { width: widthOf(words) * 11.9, height: 47 }, 1)).toBeNull();
    // The phone draws them larger itself.
    const larger = nextLook(words, "@noura", { width: widthOf(words) * 10, height: 47 }, 1.3);
    expect((larger?.size ?? 0) * 1.3).toBeGreaterThanOrEqual(12);
  });

  it("never takes a part of the player's own name for it", () => {
    const long = "@abdulrahman_alshehri";
    expect(nextLook(words, long, { width: 110, height: 47 }, 1)).not.toBeNull();
    expect(nextLook(words, long, { width: 110, height: 31 }, 1)).toBeNull();
  });
});
