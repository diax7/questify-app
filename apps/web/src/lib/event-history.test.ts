import type { EventHistoryEntry } from "@questify/shared";
import { describe, expect, it } from "vitest";
import {
  historyDetail,
  historyIcon,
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
    expect(historyWords("reward.update")).toBe("console.history.rewardChange");
    expect(historyWords("event.something_new")).toBe("console.history.eventEdit");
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
