import { draw, stylesIn } from "#src/testing/draw.ts";
import { hasArt, wordsOf } from "#src/testing/souk.ts";
import { DEFAULT_TERMS, type Language } from "@questify/shared";
import { createElement as h, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { readActivity } from "#src/event/activity-api.ts";
import { emptyPurses, noteBalance } from "#src/event/purse.ts";

const held = vi.hoisted(() => ({ record: null as unknown }));

vi.mock("expo-router", () => ({ router: {}, useIsFocused: () => true }));
vi.mock("#src/api/app-session.ts", () => ({ api: {}, keyValueStore: {} }));
vi.mock("#src/event/EventContext.tsx", () => ({
  useEvent: () => ({ eventId: "fair", events: [{ id: "fair", timezone: "Asia/Riyadh" }] }),
  useTerms: () => DEFAULT_TERMS,
  useCurrencyIcon: () => DEFAULT_TERMS.currency.icon,
}));
vi.mock("#src/event/EventScreen.tsx", () => ({
  EventPage: ({ action, children }: Readonly<{ action?: ReactNode; children?: ReactNode }>) =>
    h("main", {}, h("header", {}, action), children),
}));
vi.mock("#src/event/quest-list.ts", () => ({
  useQuestList: () => ({ categories: [{ quests: [{ id: "write", type: "submission" }] }] }),
}));
vi.mock("#src/souk/use-history.ts", () => ({
  useHistory: () => ({ record: held.record, without: null, more: null, further: "rest" }),
}));

const { History } = await import("#src/souk/History.tsx");

const quest = { type: "quest", questId: "write" };
const at = "2030-01-01T10:28:00Z";
const none = { scoreDelta: 0, balanceDelta: 0 };
const pin = { en: "Brass pin", ar: "دبوس نحاسي" };

/** The page with one line of the record on it. */
function page(language: Language, line: object) {
  held.record = readActivity({
    entries: [{ id: "1", at, ...none, title: null, reason: { type: "x" }, ...line }],
    nextCursor: null,
  });
  return draw(h(History, { eventId: "fair" }), { language });
}
const line = (language: Language, given: object) =>
  wordsOf(page(language, given)).replaceAll(/[\u2066\u2069]/gu, "");

beforeEach(() => {
  emptyPurses();
  noteBalance("fair", 140);
});

describe("the points history", () => {
  it("has the purse at its head, which leads nowhere from here", () => {
    const html = page("en", { kind: "welcome", scoreDelta: 10, balanceDelta: 10 });
    const [head = ""] = /<header>.*?<\/header>/su.exec(html) ?? [];
    expect(head).toContain('aria-label="Balance 140"');
    expect(head).not.toContain('role="button"');
  });

  it("says of an answer in review what it may pay beside that word, not among what is booked", () => {
    const waiting = {
      kind: "pending",
      points: 30,
      title: { en: "Write a wish", ar: "اكتب أمنية" },
      reason: quest,
    };
    expect(line("en", waiting)).toBe("140 Write a wish In review · 30 points");
    expect(line("ar", waiting)).toBe("140 اكتب أمنية بانتظار المراجعة · نقاط: 30");
    const html = page("en", waiting);
    expect(hasArt(html, "quest-submission")).toBe(true);
    expect(hasArt(html, "hourglass")).toBe(false);
  });

  it("says what became of a prize under its name, with the desk's seal where no amount stands", () => {
    const given = { kind: "handover", title: pin };
    expect(line("en", given)).toMatch(/Brass pin Picked up · 13:28$/u);
    expect(line("ar", given)).toMatch(/دبوس نحاسي استلام · 13:28$/u);
    expect(hasArt(page("en", given), "check")).toBe(true);
    const reserved = { kind: "redeem", title: pin, balanceDelta: -40 };
    expect(line("en", reserved)).toMatch(/Brass pin Reserved · 13:28 -40$/u);
    expect(hasArt(page("en", reserved), "check")).toBe(false);
  });

  it("says what the ranking lost beside the time, which an Arabic line would draw in its place", () => {
    const taken = { kind: "removal", scoreDelta: -50, balanceDelta: -20 };
    expect(line("en", taken)).toMatch(/Ranking points -50 · 13:28 -20$/u);
    expect(wordsOf(page("ar", taken))).toMatch(/نقاط الترتيب \u2066-50\u2069 · 13:28/u);
  });

  it("cuts nothing off: the reason, the ranking's points and the time stand nowhere else", () => {
    const title = { en: "Tell us about your visit", ar: "حدّثنا عن زيارتك" };
    const html = page("en", { kind: "removal", title, scoreDelta: -50, balanceDelta: -20 });
    expect(stylesIn(html).flatMap((style) => style["-webkit-line-clamp"] ?? [])).toEqual([]);
  });
});
