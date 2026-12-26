import { draw } from "#src/testing/draw.ts";
import { createElement as h } from "react";
import { describe, expect, it } from "vitest";
import { AppText } from "#src/components/AppText.tsx";
import { otherLanguageOf as languageOf } from "#src/i18n/own-way.ts";

const otherLanguageOf = (text: unknown, page: "ar" | "en", own = false) =>
  languageOf(text, page, own);

describe("the language of a text on a page of the other one", () => {
  it("is its own when no word of it is in the page's", () => {
    expect(otherLanguageOf("Desert Kite Day!", "ar")).toBe("en");
    expect(otherLanguageOf("يوم الطائرات الورقية!", "en")).toBe("ar");
    expect(otherLanguageOf("2026: يوم الطائرات.", "en")).toBe("ar");
  });

  it("is the page's for the page's own words, for numbers and signs, and for nothing", () => {
    expect(otherLanguageOf("Quests", "en")).toBeUndefined();
    expect(otherLanguageOf("المهام", "ar")).toBeUndefined();
    for (const text of ["", "12:30", "×2", "+966 55", "🎉", "؟", "٢٠"]) {
      expect(otherLanguageOf(text, "ar")).toBeUndefined();
      expect(otherLanguageOf(text, "en", true)).toBeUndefined();
    }
  });

  it("is the page's for a sentence of the app with a name of the other language in it", () => {
    expect(otherLanguageOf("بدأت Desert Kite Day Riyadh", "ar")).toBeUndefined();
    expect(otherLanguageOf("Desert Kite Day Riyadh بدأت", "ar")).toBeUndefined();
    expect(otherLanguageOf("نورة العتيبي الحربي joined", "en")).toBeUndefined();
    expect(otherLanguageOf("Main stage · المسرح", "en")).toBeUndefined();
    expect(otherLanguageOf("المسرح · 17:00", "en")).toBeUndefined();
  });

  it("is Arabic for an Arabic title with a brand's name in it", () => {
    expect(otherLanguageOf("بطولة FIFA 2026", "en")).toBe("ar");
    expect(otherLanguageOf("بطولة iPhone الكبرى", "en")).toBe("ar");
    expect(otherLanguageOf("بطولة iPhone starts soon", "en")).toBeUndefined();
    expect(otherLanguageOf("FIFA بطولة", "en")).toBeUndefined();
  });

  it("is that of most of its words in what somebody wrote at length", () => {
    const arabic = "Questify يقدم لكم رحلة في الصحراء.";
    expect(otherLanguageOf(arabic, "en", true)).toBe("ar");
    expect(otherLanguageOf(arabic, "ar", true)).toBeUndefined();
    const english = "Say مرحبا at the gate and win.";
    expect(otherLanguageOf(english, "ar", true)).toBe("en");
    expect(otherLanguageOf(english, "en", true)).toBeUndefined();
  });

  it("is told of one text only, not of several parts beside each other", () => {
    expect(otherLanguageOf(["Desert", "Kite"], "ar")).toBeUndefined();
    expect(otherLanguageOf(undefined, "ar")).toBeUndefined();
  });
});

const drawn = (language: "ar" | "en", text: string, more: object = {}) =>
  draw(h(AppText, more, text), { phone: false, language });

describe("how it is drawn", () => {
  it("runs its own way and is said in its own language", () => {
    const english = drawn("ar", "Desert Kite Day!");
    expect(english).toContain('lang="en"');
    expect(english).toMatch(/direction:\s?ltr/u);
    const arabic = drawn("en", "يوم الطائرات!");
    expect(arabic).toContain('lang="ar"');
    expect(arabic).toMatch(/direction:\s?rtl/u);
  });

  it("begins on the page's side, in line with what stands around it, unless its place says otherwise", () => {
    for (const own of [false, true]) {
      expect(drawn("ar", "Desert Kite Day!", { own })).toMatch(/text-align:\s?right/u);
      expect(drawn("en", "يوم الطائرات!", { own })).toMatch(/text-align:\s?left/u);
    }
    const centred = { style: { textAlign: "center" } };
    expect(drawn("ar", "Desert Kite Day!", centred)).toMatch(/text-align:\s?center/u);
  });

  it("keeps the room beside it on the page's side", () => {
    const room = { style: { paddingEnd: 40 } };
    expect(drawn("ar", "Parade", room)).toMatch(/padding-left:\s?40px/u);
    expect(drawn("en", "المسيرة", room)).toMatch(/padding-right:\s?40px/u);
  });

  it("leaves the page's own words as they are", () => {
    expect(drawn("ar", "المهام")).not.toContain("lang=");
    expect(drawn("en", "Quests")).not.toMatch(/lang=|text-align/u);
  });
});
