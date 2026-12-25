import { createTranslator, MESSAGES } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { farewell, lieOf, PICTURE, titleType } from "#src/event/next-card.ts";
import { OVER_GUIDE, stageFor } from "#src/event/stage.ts";
import { linesOf } from "#src/event/town-name.ts";

const LONG = {
  en: "Collect five stamps from the craft stalls along the old wall, then show them at the prize desk before the end of the night!",
  ar: "اجمع خمسة أختام من أكشاك الحرف اليدوية على طول السور القديم ثم اعرضها على مكتب الجوائز قبل نهاية الليلة لتحصل على هديتك",
};

/** A screen this wide, with letters this much larger, low or not. */
const on = (width: number, scale = 1, low = false) => ({ width, scale, low });

describe("the card of the next step", () => {
  it.each([
    [390, 1, "beside"],
    [360, 1, "beside"],
    [320, 1, "under"],
    [390, 1.3, "under"],
    [320, 1.3, "stacked"],
    [390, 2, "stacked"],
    // On a tablet it is no wider than it reads well.
    [768, 1, "beside"],
    [768, 2, "stacked"],
  ] as const)("on a screen %i wide with letters %f times as large lies %s", (width, scale, lie) => {
    expect(lieOf(on(width, scale), "Name the falcon")).toBe(lie);
  });

  it("keeps together on a low phone, and gives a very long name the place of the picture", () => {
    expect(lieOf(on(375, 1, true), "Name the falcon")).toBe("under");
    for (const name of [LONG.en, LONG.ar]) {
      expect(lieOf(on(320, 1, true), name)).toBe("bare");
      expect(lieOf(on(320, 2, true), name)).toBe("bare");
      expect(lieOf(on(390), name)).toBe("beside");
    }
  });

  it.each([
    [320, 640, 0],
    [360, 640, 0],
    [375, 667, 0],
    [360, 720, 48],
    [390, 700, 0],
  ])(
    "leaves its button in view on a %ix%i phone, whatever the quest is called",
    (width, height, bottom) => {
      const stage = stageFor({ width, height }, 0, bottom);
      expect(stage.low).toBe(true);
      for (const name of [
        "Name the falcon",
        LONG.en.slice(0, 60),
        LONG.ar.slice(0, 60),
        LONG.en,
        LONG.ar,
      ]) {
        const fit = on(width, 1, stage.low);
        const lie = lieOf(fit, name);
        const { fontSize, lineHeight } = titleType(fit, name);
        const line = width - 36 - 34 - (lie === "bare" ? 0 : 56 + 14);
        const title = Math.max(PICTURE[lie], linesOf(name, line / fontSize) * lineHeight);
        // "Up next" over it; the place in two lines, the minutes and the value under it; then the button.
        const card = 17 + 26 + 4 + title + 4 + 67 + 14 + 50;
        expect(stage.words + 107 + OVER_GUIDE + card).toBeLessThanOrEqual(stage.floor);
      }
    },
  );

  it("keeps the large letters for a usual name, and takes smaller ones for a very long one", () => {
    for (const name of [
      "Name the falcon",
      "Find the hidden lantern near the old gate",
      "سمِّ الصقر",
    ]) {
      expect(titleType(on(390), name).fontSize).toBe(20);
      expect(titleType(on(320), name).fontSize).toBe(20);
    }
    for (const name of [LONG.en, LONG.ar]) {
      expect(titleType(on(320), name).fontSize).toBe(15);
      expect(titleType(on(390), name).fontSize).toBeLessThan(20);
    }
  });
});

describe("what an evening came to", () => {
  const translate = createTranslator(MESSAGES);
  const said = (language: "ar" | "en", evening: Parameters<typeof farewell>[0]) =>
    farewell(evening, (key, params) => translate(key, language, params), language)
      .replaceAll(/[\u2066-\u2069]/gu, "")
      // The number never stands alone in the next line.
      .replaceAll("\u00a0", " ");

  it("names the place once, with the points it was counted from", () => {
    const evening = { place: 7, score: 1480, ranked: true };
    expect(said("en", evening)).toBe("Rank 7 · Ranking points: 1,480");
    expect(said("ar", evening)).toBe("المركز 7 · نقاط الترتيب: 1,480");
  });

  it("names the points alone for somebody without a place, and nothing for nothing", () => {
    const evening = { place: null, score: 90, ranked: true };
    expect(said("en", evening)).toBe("Ranking points: 90");
    // Without a ranking there are no ranking points, only what was earned.
    expect(said("en", { ...evening, ranked: false })).toBe("Earned in all: 90");
    expect(said("en", { ...evening, score: 0 })).toBe("");
  });
});
