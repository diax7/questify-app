import { describe, expect, it, vi } from "vitest";
import { fetchAnnouncements, memberAnnouncementsOf } from "#src/event/announcements.ts";
import { answered, answering, refused } from "#src/testing/answers.ts";

const LUNCH = {
  id: "a0b0c0d0-0000-4000-8000-000000000001",
  title: { ar: "الغداء", en: "Lunch" },
  body: { ar: "القاعة", en: "Hall" },
  sentAt: "2026-10-29T13:00:00Z",
};

const read = (answer: Parameters<typeof answering>[0]) =>
  fetchAnnouncements(answering(answer), "fair", 50);

describe("memberAnnouncementsOf", () => {
  it("reads bounded member rows in both languages, refuses unknown shapes", () => {
    expect(memberAnnouncementsOf({ announcements: [LUNCH] })).toEqual([LUNCH]);
    expect(memberAnnouncementsOf({ announcements: [] })).toEqual([]);
    for (const body of [
      null,
      {},
      { announcements: [null] },
      { announcements: [{ ...LUNCH, body: "bad" }] },
    ])
      expect(memberAnnouncementsOf(body)).toBeUndefined();
  });
});

describe("fetchAnnouncements", () => {
  it("asks for the event's newest and gives them as they came", async () => {
    const request = vi.fn(async () => answered({ announcements: [LUNCH] }));
    expect(await fetchAnnouncements({ request }, "fair/1", 50)).toEqual([LUNCH]);
    expect(request).toHaveBeenCalledWith({
      method: "GET",
      path: "/v1/events/fair%2F1/announcements?size=50",
    });
  });

  it("tells an event without announcements from one that could not be read, which leaves a good list standing", async () => {
    expect(await read(answered({ announcements: [] }))).toEqual([]);
    expect(await read(answered({ announcements: "?" }))).toBeNull();
    expect(await read(refused(500, "internal"))).toBeNull();
    expect(await read({ kind: "network" })).toBeNull();
    expect(await read({ kind: "signed_out" })).toBeNull();
  });
});
