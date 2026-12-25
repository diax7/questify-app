import { describe, expect, it } from "vitest";
import { whereText } from "#src/event/where.ts";

const JEDDAH = { ar: "جدة", en: "Jeddah" };
const RIYADH = { ar: "الرياض", en: "Riyadh" };
const NOWHERE = { ar: null, en: null };

describe("where an event is", () => {
  it("is its city and its place", () => {
    const venue = { ar: "مرسى اللؤلؤ", en: "Pearl Marina" };
    expect(whereText({ city: JEDDAH, venue }, "en")).toBe("Jeddah · Pearl Marina");
    expect(whereText({ city: JEDDAH, venue }, "ar")).toBe("جدة · مرسى اللؤلؤ");
  });

  it("names the city once when the place names it already", () => {
    const venue = { ar: "مرسى اللؤلؤ، جدة", en: "Pearl Marina, Jeddah" };
    expect(whereText({ city: JEDDAH, venue }, "en")).toBe("Pearl Marina, Jeddah");
    expect(whereText({ city: JEDDAH, venue }, "ar")).toBe("مرسى اللؤلؤ، جدة");
  });

  it.each([
    ["en", "RIYADH FRONT", RIYADH],
    ["en", "Khobar Corniche", { ar: "الخبر", en: "Al Khobar" }],
    ["en", "Al-Ahsa Oasis", { ar: "الأحساء", en: "Al Ahsa" }],
    ["en", "Quba road, Al Madinah Al Munawwarah", { ar: null, en: "Al Madinah Al Munawwarah" }],
    ["ar", "الكورنيش بجدة", JEDDAH],
    ["ar", "كورنيش جده", JEDDAH],
    ["ar", "واحة الاحساء", { ar: "الأحساء", en: "Al Ahsa" }],
    ["ar", "ساحة الرِّياض", RIYADH],
    ["ar", "وسط مكة", { ar: "مكة المكرمة", en: "Makkah" }],
    ["ar", "Pearl Marina, Jeddah", JEDDAH],
  ] as const)("finds the city in %s, however it is written: %s", (language, place, city) => {
    const venue = { ar: null, en: null, [language]: place };
    expect(whereText({ city, venue }, language)).toBe(place);
  });

  it("does not take a part of another word for the city", () => {
    const taif = { ar: "الطائف", en: "Taif" };
    const venue = { ar: "قاعة الطائفي", en: "Taifa Hall" };
    expect(whereText({ city: taif, venue }, "en")).toBe("Taif · Taifa Hall");
    expect(whereText({ city: taif, venue }, "ar")).toBe("الطائف · قاعة الطائفي");
  });

  it("is what there is of the two, and nothing without either", () => {
    expect(whereText({ city: JEDDAH, venue: NOWHERE }, "ar")).toBe("جدة");
    expect(whereText({ city: null, venue: { ar: "البلد", en: null } }, "en")).toBe("البلد");
    expect(whereText({ city: NOWHERE, venue: NOWHERE }, "en")).toBe("");
  });
});
