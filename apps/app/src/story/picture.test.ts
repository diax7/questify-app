import { describe, expect, it } from "vitest";
import { UNITS } from "#src/story/finish-view.ts";
import {
  placeAt,
  postedPicture,
  type Drawn,
  type DrawnText,
  type Told,
} from "#src/story/picture.ts";
import { HILLS } from "#src/story/sky.ts";

const HORSE = [{ kind: "art", art: "mark", x: -33, y: -33, width: 66, height: 66 }] as const;
const SPONSOR = "Presented by the Royal Commission for the Old Oasis of Diriyah and its Gardens";
const NUMBER: Told = {
  middle: "number",
  art: null,
  number: "12",
  heading: "Final rank",
  lit: "14 lanterns lit",
  lanterns: 14,
  title: "Najd Meetup",
  where: "1 Nov 2030 · Riyadh",
  souvenir: { look: HORSE, high: 66, presentedBy: "Presented by Gold Co" },
};
const MEDAL: Told = {
  ...NUMBER,
  middle: "medal",
  art: "medal-silver",
  number: null,
  heading: "2nd place",
};
const LANTERNS: Told = {
  ...NUMBER,
  middle: "lantern",
  number: null,
  heading: "14 lanterns lit",
  lit: null,
};
const THANKS: Told = {
  ...LANTERNS,
  middle: "nothing",
  heading: "Thanks for joining",
  lanterns: 0,
  souvenir: null,
};
/** The longest an evening may be called, with the longest line of a sponsor. */
const long = (told: Told): Told => ({
  ...told,
  title: "The Festival of Lantern Nights and Old Stories in the Oasis",
  where: "28 September 2030 · King Abdullah Economic City",
  souvenir: { look: HORSE, high: 66, presentedBy: SPONSOR },
});
const ALL = [NUMBER, MEDAL, LANTERNS, THANKS].flatMap((told) => [told, long(told)]);

const textsOf = (parts: readonly Drawn[]) =>
  parts.flatMap((part) => (part.kind === "text" ? [part] : []));
const said = (told: Told) => textsOf(postedPicture(told, false)).map(({ text }) => text);
const picturesOf = (parts: readonly Drawn[], name: string) =>
  parts.flatMap((part) => (part.kind === "art" && part.art === name ? [part] : []));
const lanternsOf = (told: Told, rtl = false) =>
  picturesOf(postedPicture(told, rtl), "lantern-lit").map(({ x, y, width }) => ({
    x: x + width / 2,
    y: y + width / 2,
    size: width,
  }));
/** From where to where its letters stand: those of a number are not as high as its room. */
const standsIn = (told: Told, { text, y, height }: DrawnText) =>
  text === told.number ? [y + height * 0.2, y + height * 0.93] : [y, y + height];
/** The lines of a text as they break, and how far their letters reach from the middle; the last one is seldom full. */
const rowsOf = ({ text, y, size, line, lines, width }: DrawnText) => {
  const wide = Array.from(text).length * size * 0.49 * (lines > 1 ? 1.08 : 1);
  return Array.from({ length: lines }, (_, index) => ({
    text,
    from: y + index * line,
    to: y + (index + 1) * line,
    half: Math.min(width, wide - index * width) / 2,
  }));
};
const titled = (told: Told) =>
  textsOf(postedPicture(told, false)).find(({ text }) => text === told.title);
/** The way of a trail is shown by sparks. */
const sparksOf = (told: Told) =>
  postedPicture(told, false).filter((part) => part.kind === "plate").length;
const byHeight = (a: Readonly<{ size: number }>, b: Readonly<{ size: number }>) => b.size - a.size;

describe("the picture to post", () => {
  it("says what the evening came to, the event, its day and one souvenir, and has Questify's mark", () => {
    expect(postedPicture(NUMBER, false)[0]).toMatchObject({
      kind: "art",
      art: "finish-night",
      ...UNITS,
    });
    expect(said(NUMBER)).toEqual([
      "12",
      "Final rank",
      "14 lanterns lit",
      "Najd Meetup",
      "1 Nov 2030 · Riyadh",
      "Presented by Gold Co",
      "Questify",
    ]);
    expect(said(THANKS)).toEqual([
      "Thanks for joining",
      "Najd Meetup",
      "1 Nov 2030 · Riyadh",
      "Questify",
    ]);
    expect(picturesOf(postedPicture(NUMBER, false), "mark")).toHaveLength(2);
  });

  it("has every word on the night over the hills, one under the other, and at least 16 units high", () => {
    for (const told of ALL)
      for (const rtl of [false, true]) {
        const texts = textsOf(postedPicture(told, rtl));
        texts.forEach((one, index) => {
          const { text, x, width, height, size, line, lines } = one;
          const [from = 0, to = 0] = standsIn(told, one);
          expect(size, text).toBeGreaterThanOrEqual(16);
          expect(lines * line, text).toBeLessThanOrEqual(height + 0.001);
          expect(from, text).toBeGreaterThanOrEqual(44);
          if (text === "Questify") return;
          expect(to, text).toBeLessThanOrEqual(HILLS);
          if (text !== told.number) {
            expect(x, text).toBeGreaterThanOrEqual(30);
            expect(x + width, text).toBeLessThanOrEqual(UNITS.width - 30);
          }
          expect(to, text).toBeLessThanOrEqual((texts[index + 1]?.y ?? Infinity) + 0.001);
        });
      }
  });

  it("gives a long name smaller letters and more lines", () => {
    const [short, much] = [titled(MEDAL), titled(long(MEDAL))];
    expect(short).toMatchObject({ size: 23, lines: 1 });
    expect(much?.lines).toBeGreaterThan(1);
    expect(much?.size).toBeLessThan(23);
  });

  it("hangs a medal large in its arch, and has the trail only without one", () => {
    const parts = postedPicture(MEDAL, false);
    expect(picturesOf(parts, "medal-silver")[0]?.height).toBeGreaterThanOrEqual(110);
    const arch = lanternsOf(MEDAL);
    expect(new Set(arch.map(({ size }) => size)).size).toBe(1);
    expect(arch.length).toBe(lanternsOf({ ...MEDAL, lanterns: 1 }).length);
    expect([sparksOf(MEDAL), sparksOf(THANKS)]).toEqual([0, 0]);
    expect(sparksOf(NUMBER)).toBeGreaterThan(20);
  });

  it("has a lantern for each that was lit, up to a full trail; without a place the last of them hangs large", () => {
    const many = (told: Told) =>
      [1, 3, 14, 80].map((lanterns) => lanternsOf({ ...told, lanterns }).length);
    expect(many(NUMBER)).toEqual([1, 3, 14, 24]);
    expect(many(LANTERNS)).toEqual([1, 3, 14, 25]);
    const [largest, next] = lanternsOf(LANTERNS).toSorted(byHeight);
    expect(largest?.x).toBe(UNITS.width / 2);
    expect(largest?.size).toBeGreaterThan(80);
    expect(next?.size).toBeLessThanOrEqual(34);
  });

  it("keeps the trail beside the words, at the side a person reads to", () => {
    for (const told of [NUMBER, LANTERNS, long(NUMBER), long(LANTERNS)])
      for (const rtl of [false, true]) {
        const words = textsOf(postedPicture(told, rtl)).filter(({ text }) => text !== told.number);
        const rows = words.flatMap(rowsOf);
        for (const { x, y, size } of lanternsOf(told, rtl).filter((one) => one.size <= 34)) {
          expect(Math.sign(x - UNITS.width / 2)).toBe(rtl ? -1 : 1);
          const inner = Math.abs(x - UNITS.width / 2) - (size * 0.55) / 2;
          for (const { text, from, to, half } of rows)
            if (from < y + size / 2 && to > y - size / 2)
              expect(inner, `${text}, ${y}`).toBeGreaterThan(half);
        }
      }
  });
});

describe("placeAt", () => {
  it("writes a place in the middle of its room, and a longer one smaller", () => {
    const at = { x: 180, y: 120, size: 100 };
    const sizes = ["4", "14", "128", "1,204"].map((number) => placeAt(number, at).size);
    expect(sizes).toEqual(sizes.toSorted((a, b) => b - a));
    expect(new Set(sizes).size).toBe(4);
    expect(placeAt("4", at)).toMatchObject({ x: 80, y: 70, width: 200, height: 100 });
  });
});
