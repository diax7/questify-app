import { describe, expect, it } from "vitest";
import { LABEL, labelRoom, placeIn, widthOf } from "#src/components/dock-label.ts";

/** Every name the app itself gives a place in the bar, with its real width: measured in the label font, in sizes of its letters. */
const EVENT = {
  en: { Home: 2.859, Map: 2.118, Quests: 3.473, Rewards: 4.133, Scan: 2.406, Ranking: 3.861 },
  ar: {
    الرئيسية: 3.662,
    الخريطة: 3.296,
    المهام: 2.61,
    الجوائز: 2.766,
    المسح: 2.923,
    الترتيب: 3.284,
  },
} as const;
const OUTSIDE = {
  en: { Home: 2.859, Journey: 3.961, Explore: 3.672, Profile: 3.091, Scan: 2.406 },
  ar: { الرئيسية: 3.662, رحلتي: 2.534, استكشف: 4.241, ملفي: 2.24, المسح: 2.923 },
} as const;
const BARS = [EVENT.en, EVENT.ar, OUTSIDE.en, OUTSIDE.ar].map((bar) => Object.entries(bar));

describe("the names in the bottom bar", () => {
  it.each([320, 360, 375, 390, 430, 768])(
    "stand apart at the largest letters on a screen %i wide",
    (width) => {
      const place = placeIn(width, 2);
      for (const bar of BARS) {
        const room = labelRoom(
          bar.map(([name]) => name),
          place,
        );
        for (const [name, wide] of bar)
          expect(wide * LABEL * room, `${name} at ${room}`).toBeLessThanOrEqual(place - 2);
      }
    },
  );

  it("grow as far as they may where there is room, and never get smaller than usual", () => {
    for (const bar of BARS)
      expect(
        labelRoom(
          bar.map(([name]) => name),
          placeIn(390, 2),
        ),
      ).toBeGreaterThan(1.29);
    expect(labelRoom(["Treasurehunting"], placeIn(320, 2))).toBe(1);
  });

  it("knows the letters of the font: rather a little too wide than too narrow", () => {
    for (const [name, wide] of BARS.flat()) {
      expect(widthOf(name), name).toBeGreaterThan(wide * 0.98);
      expect(widthOf(name), name).toBeLessThan(wide * 1.12);
    }
  });

  it("gives the word of a longer name a line of its own", () => {
    const place = placeIn(320, 2);
    expect(labelRoom(["مكتب الجوائز"], place)).toBe(labelRoom(["الجوائز", "مكتب"], place));
  });
});
