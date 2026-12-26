import { describe, expect, it } from "vitest";
import { laidOver, sameValue } from "#src/lib/laid-over.ts";

describe("whether two values hold the same", () => {
  it("looks into objects and lists, whatever the order of the names", () => {
    const body = { quests: [{ title: "Gate", xp: 5 }], on: true };
    expect(sameValue(body, { on: true, quests: [{ xp: 5, title: "Gate" }] })).toBe(true);
    expect(sameValue(body, { on: true, quests: [{ xp: 6, title: "Gate" }] })).toBe(false);
    expect(sameValue(body, { on: true, quests: [] })).toBe(false);
    expect(sameValue([1, 2], [2, 1])).toBe(false);
  });

  it("tells a name that is missing from one that holds nothing, and a list from an object", () => {
    expect(sameValue({ a: undefined }, { b: undefined })).toBe(false);
    expect(sameValue({ a: 1 }, { a: 1, b: undefined })).toBe(false);
    expect(sameValue([], {})).toBe(false);
    expect(sameValue(null, {})).toBe(false);
    expect(sameValue(undefined, null)).toBe(false);
    expect(sameValue(undefined, undefined)).toBe(true);
  });
});

describe("what was typed, laid over what is saved by now", () => {
  const opened = { name: { ar: "شتاء", en: "Winter" }, xp: "300", item: null as string | null };

  it("keeps the typed fields and lets every other one follow the saved one", () => {
    const typed = { ...opened, name: { ...opened.name, en: "Winter nights" } };
    const saved = { name: { ar: "الشتاء", en: "Winter" }, xp: "500", item: "frame-gold" };
    expect(laidOver({ from: opened, to: typed }, saved)).toEqual({
      name: { ar: "الشتاء", en: "Winter nights" },
      xp: "500",
      item: "frame-gold",
    });
  });

  it("keeps what was typed where somebody else has changed the same field", () => {
    const typed = { ...opened, xp: "350" };
    expect(laidOver({ from: opened, to: typed }, { ...opened, xp: "500" }).xp).toBe("350");
  });

  it("is the saved one as long as nothing is typed, or once it was typed back", () => {
    const saved = { ...opened, xp: "500" };
    expect(laidOver({ from: opened, to: { ...opened } }, saved)).toBe(saved);
  });

  it("keeps a field that was emptied: nothing is also something typed", () => {
    const row = { ar: "ابدأ", en: "Start" } as Readonly<Record<"ar" | "en", string | null>>;
    const typed = { ...row, en: null };
    expect(laidOver({ from: row, to: typed }, { ar: "هيا", en: "Go" })).toEqual({
      ar: "هيا",
      en: null,
    });
  });
});
