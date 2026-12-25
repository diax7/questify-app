import type { EventHistoryEntry } from "@questify/shared";
import { describe, expect, it } from "vitest";
import {
  historyDetail,
  historyIcon,
  historyLines,
  historyWho,
  historyWords,
  readHistory,
} from "#src/lib/event-history.ts";
import { translatorFor } from "#src/lib/language.ts";

const en = translatorFor("en");
const ar = translatorFor("ar");

const entry: EventHistoryEntry = {
  id: "12",
  at: "2026-12-25T06:00:54.045Z",
  action: "quest.update",
  actor: "staff",
  email: "owner@example.com",
  reference: "7f56b9d4",
  name: { ar: "الصقر", en: "Falcon" },
  changes: [{ field: "points", before: 40, after: 90 }],
};

/** The text without the marks that only tell a browser which way each part reads. */
const plain = (text: string | undefined): string | undefined =>
  text?.replace(/[\u200E\u200F\u2066-\u2069]/g, "").replaceAll("\u00A0", " ");

/** What an action is called in both languages. */
const said = (action: string) => [en(historyWords(action)), ar(historyWords(action))];

/** A pin put on a map on one day, unless it says otherwise. */
const pin = (id: string, at: string, change: Partial<EventHistoryEntry> = {}) => ({
  ...entry,
  id,
  at: `2026-12-24T${at}Z`,
  action: "map.pin_create",
  reference: null,
  name: { ar: "خريطة الوادي", en: "Valley map" },
  changes: [],
  ...change,
});

const told = (entries: readonly EventHistoryEntry[]) =>
  historyLines(entries, "en", en).map(({ id, title, detail, times }) => [
    id,
    title,
    plain(detail),
    times,
  ]);

describe("the event's history", () => {
  it("reads one answer as a page of a list", () => {
    expect(readHistory({ entries: [entry], nextCursor: "abc" })).toEqual({
      rows: [entry],
      next: "abc",
      extra: null,
    });
  });

  it("refuses an answer of another shape, and one with a field nobody agreed to show", () => {
    expect(readHistory(undefined)).toBeUndefined();
    expect(readHistory({ entries: [] })).toBeUndefined();
    const secret = { ...entry, changes: [{ field: "entryCode", before: "a", after: "b" }] };
    expect(readHistory({ entries: [secret], nextCursor: null })).toBeUndefined();
  });

  it("says what it was about and what is different now, in the page's language", () => {
    expect(plain(historyDetail(entry, "en", en))).toBe("Falcon · Points from 40 to 90");
    expect(plain(historyDetail(entry, "ar", ar))).toBe("الصقر · نقاط من 40 إلى 90");
  });

  it("falls back to the other language, then to its number, and says no more than there is", () => {
    const changes: EventHistoryEntry["changes"] = [];
    const named = { ...entry, name: { ar: "الصقر", en: null }, changes };
    expect(plain(historyDetail(named, "en", en))).toBe("الصقر");
    const unnamed = { ...entry, name: { ar: null, en: null }, changes };
    expect(plain(historyDetail(unnamed, "en", en))).toBe("7f56b9d4");
    expect(historyDetail({ ...unnamed, reference: null }, "en", en)).toBeUndefined();
  });

  it("names who did it, and never which person of Questify", () => {
    expect(historyWho(entry, en)).toBe("owner@example.com");
    expect(historyWho({ ...entry, email: null }, en)).toBe("Team member");
    expect(historyWho({ ...entry, actor: "support", email: null }, en)).toBe(
      en("support.questify"),
    );
  });

  it("has words of its own for the gifts of a quest, and plain ones for what it does not know", () => {
    expect(historyWords("quest_item.create")).toBe("eventChanges.itemAdded");
    expect(historyWords("quest.delete")).toBe("console.history.questDelete");
    expect(historyWords("event.something_new")).toBe("console.history.eventEdit");
  });

  it("says exactly what was done, a sent announcement apart from a scheduled one", () => {
    expect(said("announcement.send")).toEqual(["Announcement sent", "أُرسل إعلان"]);
    expect(said("announcement.schedule")).toEqual(["Announcement scheduled", "جُدول إعلان"]);
    expect(said("map.create")).toEqual(["Map added", "أُضيفت خريطة"]);
    expect(said("souvenir.stop")).toEqual(["Souvenir stopped", "أُوقف منح تذكار"]);
  });

  describe("in lines", () => {
    it("says once what one person did to one thing again and again within a minute", () => {
      const between = pin("8", "15:57:41.100", { action: "map.save" });
      const pins = [
        pin("9", "15:57:42.200"),
        between,
        pin("7", "15:57:40.900"),
        pin("6", "15:57:02"),
      ];
      expect(told(pins)).toEqual([
        ["9", "Pin added to a map", "Valley map", 3],
        ["8", "Map edited", "Valley map", 1],
      ]);
    });

    it("keeps apart what another person did, to another thing, with another number or in another minute", () => {
      const first = pin("9", "15:57:42.200");
      const others = [
        pin("8", "15:57:42", { email: "editor@example.com" }),
        pin("7", "15:57:42", { name: { ar: "خريطة البوابة", en: "Gate map" } }),
        pin("6", "15:57:42", { changes: [{ field: "points", before: 1, after: 2 }] }),
        pin("5", "15:56:59"),
      ];
      expect(told([first, ...others]).map(([id, , , times]) => [id, times])).toEqual([
        ["9", 1],
        ["8", 1],
        ["7", 1],
        ["6", 1],
        ["5", 1],
      ]);
    });
  });

  it.each([
    ["event.branding.update", "palette"],
    ["event.update", "edit"],
    ["event.results_revealed", "trophy"],
    ["quest_item.create", "compass"],
    ["reward.update", "gift"],
    ["something.new", "clock"],
  ] as const)("shows %s with the picture of its page", (action, icon) => {
    expect(historyIcon(action)).toBe(icon);
  });
});
