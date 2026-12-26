import { expect, it, vi } from "vitest";

vi.mock("react-native", () => ({
  StyleSheet: { flatten: (style: unknown) => Object.assign({}, ...[style].flat(9)) as object },
}));

const { largerWords, timesOwnSize, wordsAt } = await import("#src/components/larger-words.ts");

it("lets a line grow with its letters, so an Arabic letter keeps its feet", () => {
  const button = [{ fontSize: 14, color: "#fff" }, [{ fontSize: 15, lineHeight: 22 }]];
  const large = largerWords(button, 1.3);
  expect(large.fontSize).toBeCloseTo(19.5);
  expect(large.lineHeight).toBeCloseTo(28.6);
  expect(large.color).toBe("#fff");
  expect(large).not.toHaveProperty("letterSpacing");
});

it("keeps the air between the letters of a title", () => {
  expect(largerWords({ fontSize: 40, letterSpacing: -0.6 }, 1.5).letterSpacing).toBeCloseTo(-0.9);
});

it("grows as far as the text has room", () => {
  expect(timesOwnSize(1.3, 2)).toBe(1.3);
  expect(timesOwnSize(2, 1.4)).toBe(1.4);
  expect(timesOwnSize(1.3, 1)).toBe(1);
});

it("has no limit where the text names none, as React Native reads it", () => {
  expect(timesOwnSize(2, undefined)).toBe(2);
  expect(timesOwnSize(2, null)).toBe(2);
  expect(timesOwnSize(2, 0)).toBe(2);
});

it("leaves a text of the usual or a smaller size to the phone", () => {
  const style = { fontSize: 15, lineHeight: 22 };
  expect(wordsAt(1, 2, style)).toEqual({ style });
  expect(wordsAt(0.85, 2, style)).toEqual({ style });
  expect(wordsAt(1.5, 1.2, style)).toEqual({
    allowFontScaling: false,
    style: { fontSize: 18, lineHeight: 26.4 },
  });
});
