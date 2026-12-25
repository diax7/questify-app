import { describe, expect, it } from "vitest";
import {
  announcementIssueKey,
  announcementMax,
  announcementOrder,
  announcementPayload,
  blankAnnouncement,
  inLanguage,
  readAnnouncements,
  readAudience,
  refusedAnnouncement,
  textProblemOf,
  timeProblemOf,
} from "#src/lib/announcements.ts";
const GOOD = { titleAr: "الغداء", titleEn: "Lunch", bodyAr: "القاعة ٢", bodyEn: "Hall 2" };
describe("the dashboard announcement draft", () => {
  it("starts empty and cannot send an invalid draft", () => {
    expect(announcementPayload(blankAnnouncement(), false, "", "Asia/Riyadh")).toBeNull();
    expect(
      announcementPayload({ ...GOOD, bodyAr: "example.com" }, false, "", "Asia/Riyadh"),
    ).toBeNull();
  });
  it("cleans and converts the event's wall time, not the browser's zone", () => {
    expect(announcementPayload(GOOD, true, "2026-11-01T15:00", "Asia/Riyadh")).toEqual({
      ...GOOD,
      bodyAr: "القاعة 2",
      sendAt: "2026-11-01T12:00:00.000Z",
    });
    expect(announcementPayload(GOOD, false, "", "Asia/Riyadh")?.sendAt).toBeNull();
  });
  it("refuses empty, impossible local times and unknown zones without throwing", () => {
    for (const local of ["", "2026-02-30T12:00", "oops"])
      expect(announcementPayload(GOOD, true, local, "Asia/Riyadh")).toBeNull();
    expect(announcementPayload(GOOD, true, "2026-11-01T15:00", "Not/AZone")).toBeNull();
  });
  it("has specific bilingual messages for every filter and time issue", () => {
    for (const issue of [
      "required",
      "too_long",
      "looks_like_address",
      "looks_like_phone",
      "control_characters",
      "sendAt:past",
      "sendAt:too_far",
      "sendAt:before_start",
      "sendAt:after_end",
    ]) {
      expect(announcementIssueKey(issue)).toMatch(/^announcements.page.issue./);
    }
  });
});

const ROW = {
  id: "11111111-1111-4111-8111-111111111111",
  ...GOOD,
  status: "sent",
  sendAt: "2026-11-01T12:00:00Z",
  sentAt: "2026-11-01T12:00:05Z",
  rehearsal: false,
  skipReason: null,
  delivered: 40,
  delivering: false,
} as const;

const refusal = (details: object) => refusedAnnouncement({ details });

describe("what the form says about a text or a time", () => {
  const NOW = Date.parse("2026-11-01T12:00:00Z");

  it("puts the dashboard's own language first", () => {
    expect(announcementOrder("ar").flat()).toEqual(["titleAr", "bodyAr", "titleEn", "bodyEn"]);
    expect(announcementOrder("en").flat()).toEqual(["titleEn", "bodyEn", "titleAr", "bodyAr"]);
    expect(announcementMax("titleEn")).toBeLessThan(announcementMax("bodyEn"));
  });

  it("finds what is wrong with one text without looking at the others", () => {
    const draft = { ...blankAnnouncement(), titleEn: "Lunch", bodyEn: "Write to a@example.com" };
    expect(textProblemOf(draft, "titleEn")).toBeNull();
    expect(textProblemOf(draft, "titleAr")).toBe("required");
    expect(textProblemOf(draft, "bodyEn")).toBe("looks_like_address");
  });

  it("wants a time that is far enough away, read on the event's clock", () => {
    expect(timeProblemOf("", "Asia/Riyadh", NOW)).toBe("sendAt:required");
    expect(timeProblemOf("2026-11-01T15:01", "Asia/Riyadh", NOW)).toBe("sendAt:past");
    expect(timeProblemOf("2026-11-01T15:10", "Asia/Riyadh", NOW)).toBeNull();
  });

  it("knows which field a refusal is about, and leaves the others to the API's own words", () => {
    expect(refusal({ field: "bodyAr", issue: "looks_like_phone" })).toEqual({
      field: "bodyAr",
      issue: "looks_like_phone",
    });
    expect(refusal({ field: "sendAt", issue: "sendAt:after_end" })).toEqual({
      field: "sendAt",
      issue: "sendAt:after_end",
    });
    expect(refusal({ field: "announcement", issue: "invalid" })).toBeNull();
    expect(refusal({ field: "other", issue: "required" })).toBeNull();
    expect(refusedAnnouncement(undefined)).toBeNull();
  });
});

describe("the list of announcements", () => {
  it("is read with the address of the ones after it, and refused in any other shape", () => {
    const next = { afterAt: "2026-11-01T12:00:00+00:00", afterId: ROW.id };
    const page = readAnnouncements({ announcements: [ROW], next });
    expect(page?.rows).toEqual([ROW]);
    expect(Object.fromEntries(new URLSearchParams(page?.next ?? ""))).toEqual(next);
    expect(readAnnouncements({ announcements: [ROW], next: null })?.next).toBeNull();
    expect(readAnnouncements({ announcements: [{ ...ROW, status: "gone" }], next: null })).toBe(
      undefined,
    );
  });

  it("is told in the language of the dashboard", () => {
    expect(inLanguage(ROW, "ar")).toEqual({ title: GOOD.titleAr, body: GOOD.bodyAr });
    expect(inLanguage(ROW, "en")).toEqual({ title: GOOD.titleEn, body: GOOD.bodyEn });
  });
});

describe("who can be reached now", () => {
  it("reads how many and whether they are the rehearsal's, and refuses another shape", () => {
    expect(readAudience({ members: 3, phase: "rehearsal", more: 1 })).toEqual({
      members: 3,
      phase: "rehearsal",
    });
    expect(readAudience({ members: "3", phase: "live" })).toBeUndefined();
    expect(readAudience(null)).toBeUndefined();
  });
});
