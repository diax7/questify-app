import { describe, expect, it } from "vitest";
import { boardOf, pushOf } from "#src/souk/board-light.ts";

const PIECE = 10;
const LIGHT = 0.2;

/** Every place in the lane where a light can be seen, from its start. */
function lights(push: number, width: number, rtl = false): readonly number[] {
  const piece = boardOf(width) * PIECE;
  return [0, 1, 2, 3]
    .map((at) => push + (at + (rtl ? 1 - LIGHT : LIGHT)) * piece)
    .filter((x) => x > -20 && x < width + 20)
    .map(Math.round);
}
const pair = (first: boolean, second: boolean) => [
  { at: 18, width: 170, glows: first },
  { at: 202, width: 170, glows: second },
];

describe("the lamplight on a board", () => {
  it("falls under the prize that can be had now, in both languages", () => {
    for (const rtl of [false, true])
      for (const turn of [0, 1]) {
        const [left, ...more] = lights(
          pushOf(pair(false, true), { turn, width: 390, rtl }),
          390,
          rtl,
        );
        expect(more).toEqual([]);
        expect(left).toBeGreaterThan(202 + 170 * 0.3);
        expect(left).toBeLessThan(202 + 170 * 0.7);
      }
  });

  it("never stands in the same place on two boards that follow each other", () => {
    for (const shines of [pair(true, true), pair(true, false)]) {
      const at = [0, 1, 2, 3].map(
        (turn) => lights(pushOf(shines, { turn, width: 390, rtl: false }), 390)[0] ?? 0,
      );
      for (const turn of [1, 2, 3])
        expect(Math.abs((at[turn] ?? 0) - (at[turn - 1] ?? 0))).toBeGreaterThan(40);
    }
  });

  it("is not to be seen on a phone when nothing on the board can be had", () => {
    for (const width of [320, 360, 390, 412])
      for (const rtl of [false, true]) {
        const push = pushOf(pair(false, false), { turn: 0, width, rtl });
        expect(lights(push, width, rtl), `${width}`).toEqual([]);
        expect(push).toBeLessThanOrEqual(0);
        expect(push).toBeGreaterThan(-boardOf(width) * PIECE);
      }
  });
});
