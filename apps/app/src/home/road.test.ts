import { describe, expect, it } from "vitest";
import { PAGE } from "#src/event/stage.ts";
import { PAINTING, notesRoom, roadFor, roadName, type Looks } from "#src/home/road.ts";

const PHONES = [
  [320, 568, 20, 0],
  [320, 640, 0, 0],
  [360, 740, 24, 24],
  [375, 667, 20, 0],
  [390, 844, 47, 34],
  [430, 932, 59, 34],
] as const;
const WIDE = [
  [768, 1024, 24, 20],
  [1280, 800, 0, 0],
  [1920, 1080, 0, 0],
] as const;
const roads = (looks: Looks) =>
  [...PHONES, ...WIDE].map(([width, height, top, bottom]) => ({
    window: { width, height },
    safe: { top, bottom },
    road: roadFor({ width, height }, { top, bottom }, looks),
  }));

describe("the crossroads in every window", () => {
  it.each(["gate", "shut", "signpost", "roads"] as const)(
    "fill it from side to side, looking at the %s",
    (looks) => {
      for (const { window, road } of roads(looks)) {
        expect(road.x).toBeLessThanOrEqual(0);
        expect(road.x + road.width).toBeGreaterThanOrEqual(window.width);
        expect(road.top).toBeLessThanOrEqual(0);
        // The painting ends in one colour in its last twentieth, below where the card begins.
        expect(road.top + PAINTING.height * road.scale * 0.94).toBeGreaterThan(road.card);
      }
    },
  );

  it.each(["gate", "signpost"] as const)(
    "keep the words over the %s and the card below them",
    (looks) => {
      for (const { safe, road } of roads(looks)) {
        expect(road.words).toBeGreaterThanOrEqual(safe.top + 60);
        expect(road.card - road.words).toBeGreaterThan(looks === "gate" ? 200 : 170);
      }
    },
  );

  it("show the event's picture and the way in without a scroll, on the smallest phone too", () => {
    for (const { window, safe, road } of roads("gate")) {
      const button = road.card + 12 + road.cover + 12 + 52;
      expect(button).toBeLessThanOrEqual(window.height - 73 - safe.bottom);
      expect(road.cover).toBeGreaterThanOrEqual(104);
    }
  });

  it("keep the way in in view while a note stands before it: the picture gives way", () => {
    const short = "Play is paused until 22:00";
    const long = "نجري صيانة قصيرة ونعود الساعة 22:00 إن شاء الله";
    for (const [width, height, top, bottom] of PHONES) {
      // The smallest phone has room for a note of one line.
      for (const text of height > 600 ? [short, long] : [short]) {
        const notes = notesRoom([text], width, 1);
        const road = roadFor({ width, height }, { top, bottom }, "gate", notes);
        const button = road.card + notes + 12 + road.cover + 12 + 52;
        expect(button).toBeLessThanOrEqual(height - 73 - bottom);
        expect(road.cover).toBeGreaterThanOrEqual(46);
      }
    }
    expect(notesRoom([], 390, 1)).toBe(0);
    expect(notesRoom([short], 320, 1)).toBe(63);
  });

  it("let the fennec stand between the words and the card, beside the signpost and not before it", () => {
    for (const { window, road } of roads("signpost")) {
      const { x, top, size } = road.guide;
      const post = road.x + 955 * road.scale;
      expect(top).toBeGreaterThanOrEqual(road.words + 30);
      expect(top + size).toBeGreaterThan(road.card);
      expect(size).toBeGreaterThanOrEqual(96);
      // The fennec's own outline lies between 16 % and 87 % of its picture.
      expect(x + size * 0.16).toBeGreaterThan(0);
      expect(x + size * 0.87).toBeLessThan(post + 6);
      expect(road.x + 1090 * road.scale).toBeLessThan(window.width);
    }
  });

  it("move their first card up when there are no words over it", () => {
    for (const looks of ["shut", "roads"] as const) {
      for (const [at, { road }] of roads(looks).entries()) {
        expect(road.card).toBeLessThan(roads("gate")[at]?.road.card ?? 0);
      }
    }
  });
});

describe("the name in the sky", () => {
  const small = { room: 320 - PAGE * 2 };
  const usual = { room: 390 - PAGE * 2 };

  it("is large for a short name and stays readable for a long one", () => {
    expect(roadName("Lantern Trail", usual, 1).fontSize).toBe(29);
    expect(roadName("درب الفوانيس بالرياض", usual, 1).fontSize).toBe(29);
    expect(roadName("Riyadh Technology and Innovation Week", usual, 1).fontSize).toBe(23);
    const long = "National Day Celebration at the King Abdulaziz Historical Centre, Riyadh 2026";
    expect(roadName(long, small, 1).fontSize).toBeGreaterThanOrEqual(15);
  });

  it("leaves room for the phone's larger text", () => {
    const name = "Old Town Lantern Market";
    expect(roadName(name, small, 2).fontSize).toBeLessThan(roadName(name, usual, 1).fontSize);
  });

  it("takes the smallest type for a word no line can hold", () => {
    expect(roadName("W".repeat(90), small, 1).fontSize).toBe(13);
  });
});
