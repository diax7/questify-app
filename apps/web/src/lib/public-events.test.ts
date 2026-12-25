import { describe, expect, it, vi } from "vitest";
import {
  emblemOf,
  fetchPublicEvents,
  forEveryone,
  ownPictureOf,
  readPublicEvents,
} from "#src/lib/public-events.ts";

const event = (joinCode: string) => ({
  id: `id-${joinCode}`,
  joinCode,
  name: { ar: "درب", en: "Trail" },
  venue: { ar: null, en: null },
  kind: "in_person",
  timezone: "Asia/Riyadh",
  startsAt: "2027-01-03T12:30:00Z",
  endsAt: "2027-01-03T18:30:00Z",
  statusNow: "scheduled",
});

const answer = (codes: string[], nextCursor: string | null = null) =>
  Response.json({ events: codes.map(event), nextCursor });

const request = (fetchImpl: typeof fetch) => ({ apiOrigin: "http://api:3000", fetchImpl });
const codesOf = (events: readonly { joinCode: string }[] | undefined) =>
  events?.map(({ joinCode }) => joinCode);

describe("the public list", () => {
  it("is refused as a whole when one event has another shape", () => {
    expect(readPublicEvents({ events: [event("AAAA")], nextCursor: "x" })?.next).toBe("x");
    expect(readPublicEvents({ events: [event("AAAA"), { id: 7 }], nextCursor: null })).toBe(
      undefined,
    );
    expect(readPublicEvents({ nextCursor: null })).toBe(undefined);
  });

  it("is read page by page, up to the number asked for", async () => {
    const ask = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(answer(["AAAA", "BBBB"], "next page"))
      .mockResolvedValueOnce(answer(["CCCC"], "more"));
    expect(codesOf(await fetchPublicEvents(request(ask), 3))).toEqual(["AAAA", "BBBB", "CCCC"]);
    expect(ask.mock.calls.map(([url]) => url)).toEqual([
      "http://api:3000/v1/public/events?limit=3",
      "http://api:3000/v1/public/events?limit=1&cursor=next+page",
    ]);
  });

  it("keeps what it has when a later page fails, and says nothing when the first one does", async () => {
    const half = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(answer(["AAAA"], "next"))
      .mockRejectedValueOnce(new Error("no connection"));
    expect(codesOf(await fetchPublicEvents(request(half), 200))).toEqual(["AAAA"]);
    const none = vi.fn<typeof fetch>().mockResolvedValue(new Response("", { status: 503 }));
    expect(await fetchPublicEvents(request(none), 200)).toBe(undefined);
  });
});

const listed = (more: object) =>
  readPublicEvents({ events: [{ ...event("AAAA"), ...more }] })?.events ?? [];
const pictures = (more: object) => listed(more).map(ownPictureOf);
const emblems = (more: object) => listed(more).map(emblemOf);

describe("an event's own picture on the first page", () => {
  it("is the one at the public picture door when the list has its mark, with its copies to choose from", () => {
    const door = "/v1/public/events/AAAA/images/banner";
    expect(pictures({ branding: { banner: "1f2e" } })).toEqual([
      {
        src: door,
        srcSet: `${door}?size=small 400w, ${door}?size=medium 1080w, ${door} 2048w`,
      },
    ]);
  });

  it("is none for an event without a banner, and the list is still read", () => {
    expect(pictures({ branding: { banner: null } })).toEqual([null]);
    expect(pictures({ branding: null })).toEqual([null]);
    expect(pictures({})).toEqual([null]);
  });
});

describe("an event's emblem on the first page", () => {
  it("is the one at the public picture door when the list says that there is one", () => {
    expect(emblems({ branding: { banner: null, logo: true } })).toEqual([
      "/v1/public/events/AAAA/images/logo",
    ]);
  });

  it("is none without one, and from a list that does not say it yet", () => {
    expect(emblems({ branding: { banner: "1f2e", logo: false } })).toEqual([null]);
    expect(emblems({ branding: { banner: "1f2e" } })).toEqual([null]);
    expect(emblems({ branding: null })).toEqual([null]);
    expect(emblems({})).toEqual([null]);
  });
});

describe("one answer for everyone", () => {
  it("is read once while it is fresh, also by a crowd that asks at the same moment", async () => {
    let clock = 0;
    const read = vi.fn(async () => clock);
    const ask = forEveryone(read, 60, () => clock);
    expect(await Promise.all([ask(), ask(), ask()])).toEqual([0, 0, 0]);
    clock = 59;
    expect(await ask()).toBe(0);
    clock = 60;
    expect(await ask()).toBe(60);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("is asked for again after it failed", async () => {
    const read = vi.fn<() => Promise<string | undefined>>();
    read.mockResolvedValueOnce(undefined).mockResolvedValueOnce("events");
    const ask = forEveryone(read, 60_000);
    expect(await ask()).toBe(undefined);
    expect(await ask()).toBe("events");
  });
});
