import { MESSAGES } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { translatorFor } from "#src/lib/language.ts";
import {
  FILTERS,
  filterFrom,
  filterKey,
  isUnread,
  photoRanOut,
  readSubmissions,
  reasonIn,
  rejectionOf,
  statusKey,
  usualReasons,
  type QueueItem,
} from "#src/lib/submissions.ts";

const item = (id: string): QueueItem => ({
  id,
  questId: "q",
  questTitle: { ar: null, en: "Quest" },
  enrollmentId: "e",
  username: "sam",
  avatar: "fox",
  text: "hello",
  points: 5,
  status: "approved",
  auto: true,
  marked: false,
  reason: null,
  reasonSystem: false,
  createdAt: "2026-11-07T10:00:00Z",
  reviewedAt: null,
  seenAt: null,
});

describe("the submissions queue", () => {
  it("names each status and each tab in both languages", () => {
    for (const status of ["pending", "approved", "rejected", "removed"] as const) {
      expect(MESSAGES[statusKey(status)].en).not.toBe("");
    }
    expect(statusKey("removed")).toBe("submissions.status.removed");
    for (const filter of FILTERS) {
      expect(MESSAGES[filterKey(filter)].ar).not.toBe("");
    }
    expect(FILTERS).toEqual(["pending", "unseen", "marked", "done"]);
    expect(new Set(FILTERS.map(filterKey)).size).toBe(4);
  });

  it("opens the queue an address names, and the waiting ones for anything else", () => {
    expect(filterFrom("unseen")).toBe("unseen");
    expect(filterFrom("all")).toBe("pending");
    expect(filterFrom("nonsense")).toBe("pending");
  });

  it("calls only an auto-approved one that nobody has opened unread", () => {
    expect(isUnread(item("a"))).toBe(true);
    expect(isUnread({ ...item("a"), seenAt: "2026-11-07T10:05:00Z" })).toBe(false);
    expect(isUnread({ ...item("a"), auto: false })).toBe(false);
    expect(isUnread({ ...item("a"), status: "removed" })).toBe(false);
  });

  it("reads one answer of the queue, and nothing from another shape", () => {
    expect(readSubmissions({ submissions: [item("a")], nextCursor: "a" })).toEqual({
      rows: [item("a")],
      next: "a",
      extra: null,
    });
    expect(readSubmissions({ nextCursor: null })).toBeUndefined();
    expect(readSubmissions(undefined)).toBeUndefined();
  });
});

describe("why an answer is rejected", () => {
  const [en, ar] = [translatorFor("en"), translatorFor("ar")];

  it("is mostly one of four reasons in the words of the page, and those are sent with their key", () => {
    expect(usualReasons(en)).toEqual([
      "Not clear",
      "Not what was asked",
      "Duplicate",
      "Breaks the rules",
    ]);
    const [unclear = ""] = usualReasons(ar);
    expect(rejectionOf(unclear, ar)).toEqual({
      decision: "reject",
      reason: unclear,
      reasonKey: "unclear",
    });
  });

  it("goes without a key in words of the team's own", () => {
    const reason = "The lantern is not lit";
    expect(rejectionOf(reason, en)).toEqual({ decision: "reject", reason });
  });

  it("is read in the language of the page when it is a usual one, and as it was written otherwise", () => {
    const [, , repeat = ""] = usualReasons(ar);
    expect(reasonIn({ reason: repeat, reasonKey: "repeat" }, en)).toBe("Duplicate");
    expect(reasonIn({ reason: "قصيرة جدًا", reasonKey: null }, en)).toBe("قصيرة جدًا");
    // A server that sends no key yet, and one that knows more of them than this page.
    expect(reasonIn({ reason: "قصيرة جدًا" }, en)).toBe("قصيرة جدًا");
    expect(reasonIn({ reason: "قصيرة جدًا", reasonKey: "short" }, en)).toBe("قصيرة جدًا");
    expect(reasonIn({ reason: null }, en)).toBeNull();
  });
});

const photo = (photoExpiresAt: string | null) => ({ photoUrl: "/m/a", photoExpiresAt });

describe("a photo's link", () => {
  const NOW = Date.parse("2026-11-12T10:00:00Z");

  it("has run out once its time is over, or so close to it that the photo would not load", () => {
    expect(photoRanOut(photo("2026-11-12T10:05:00Z"), NOW)).toBe(false);
    expect(photoRanOut(photo("2026-11-12T10:00:10Z"), NOW)).toBe(true);
    expect(photoRanOut(photo("2026-11-12T09:00:00Z"), NOW)).toBe(true);
  });

  it("is never read again for a photo without a link, or with a time nobody can read", () => {
    expect(photoRanOut({ photoUrl: null, photoExpiresAt: "2026-11-12T09:00:00Z" }, NOW)).toBe(
      false,
    );
    expect(photoRanOut(photo(null), NOW)).toBe(false);
    expect(photoRanOut(photo("soon"), NOW)).toBe(false);
  });
});
