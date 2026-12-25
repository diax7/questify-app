import { describe, expect, it } from "vitest";
import { stageFor } from "#src/event/stage.ts";
import { linesOf, NAME_LINES, NAME_ROOM, nameType } from "#src/event/town-name.ts";

const phone = (width: number) => stageFor({ width, height: 844 }, 47);
const LONG = {
  en: "The Grand Riyadh Season Family Weekend and Night Market Trail",
  ar: "مهرجان الرياض العائلي لنهاية الأسبوع والسوق الليلي بالدرعية",
};

describe("the event's name on its road", () => {
  it("is large while it fits one line, and takes two lines before it gets small", () => {
    expect(nameType("Leap", phone(390), 1)).toEqual({
      fontSize: 31,
      lineHeight: 43,
      letterSpacing: -0.3,
    });
    for (const name of ["Riyadh Lantern Trail", "درب الفوانيس بالرياض"]) {
      expect(nameType(name, phone(390), 1)).toMatchObject({ fontSize: 26, lineHeight: 36 });
      expect(linesOf(name, phone(390).road / 26)).toBe(2);
    }
  });

  it.each([
    { width: 320, en: 13, ar: 17 },
    { width: 360, en: 15, ar: 19 },
    { width: 390, en: 16, ar: 19 },
    { width: 430, en: 17, ar: 22 },
  ])("keeps sixty letters in three lines on a phone $width wide", ({ width, ...sizes }) => {
    for (const lang of ["en", "ar"] as const) {
      const { fontSize } = nameType(LONG[lang], phone(width), 1);
      expect(fontSize).toBe(sizes[lang]);
      expect(linesOf(LONG[lang], phone(width).road / fontSize)).toBe(3);
    }
  });

  it("knows that an Arabic word may end with a long stroke", () => {
    // The same letters: the stroke of the last one takes room, inside a word it is short.
    expect(linesOf("باب", 1.3)).toBe(Number.POSITIVE_INFINITY);
    expect(linesOf("بابا", 1.3)).toBe(1);
  });

  it("chooses a smaller type when the phone's text is large, and counts no more than it is drawn", () => {
    const [small, usual, most, larger] = [0.8, 1, NAME_ROOM, 3].map(
      (scale) => nameType(LONG.en, phone(390), scale).fontSize,
    );
    expect(small).toBe(usual);
    expect(most).toBeLessThan(usual ?? 0);
    expect(larger).toBe(most);
  });

  it("never breaks a word: a very long one gets a smaller type", () => {
    expect(linesOf("Extraordinarily", 5)).toBe(Number.POSITIVE_INFINITY);
    expect(nameType("Internationalization", phone(320), 1).fontSize).toBeLessThan(26);
    // Longer than any road: the smallest type, and the end is cut.
    expect(nameType("W".repeat(60), phone(320), 1)).toMatchObject({ fontSize: 13 });
  });

  it("has more room over the square of a wide screen", () => {
    const wide = stageFor({ width: 1280, height: 800 }, 0);
    expect(nameType("Riyadh Lantern Trail", wide, 1)).toMatchObject({ fontSize: 35 });
    const { fontSize } = nameType(LONG.en, wide, 1);
    expect(linesOf(LONG.en, wide.road / fontSize)).toBeLessThan(NAME_LINES.wide);
  });
});
