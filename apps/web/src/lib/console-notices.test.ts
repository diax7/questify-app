import { describe, expect, it } from "vitest";
import {
  bannerBodyOf,
  bannerDraftOf,
  bannerFaults,
  bannerState,
  eventResumePath,
  joinCodeOf,
  messageOf,
  readNotices,
} from "#src/lib/console-notices.ts";

const message = { ar: "نعود قريبا.", en: "Back soon." };
const banner = {
  message,
  startsAt: "2026-11-05T15:00:00.000Z",
  endsAt: "2026-11-05T18:30:00.000Z",
};

describe("pausing one event", () => {
  it("takes a join code, trimmed, and nothing else", () => {
    expect(joinCodeOf(" ABC123 ")).toBe("ABC123");
    expect(joinCodeOf("a b")).toBeUndefined();
    expect(joinCodeOf("")).toBeUndefined();
  });

  it("knows what the players read there, and that they read nothing while they play", () => {
    const event = { joinCode: "ABC123", name: "Najd nights" };
    const paused = {
      banner: null,
      maintenance: {
        global: null,
        events: [{ eventId: "0f0", joinCode: "ABC123", name: { ar: null, en: "Najd" }, message }],
      },
    };
    expect(messageOf(paused, event)).toEqual(message);
    expect(messageOf(paused, { ...event, joinCode: "OTHER1" })).toBeNull();
    expect(messageOf(paused, "all")).toBeNull();
    const all = { ...paused, maintenance: { global: message, events: [] } };
    expect(messageOf(all, "all")).toEqual(message);
    expect(messageOf(all, event)).toBeNull();
  });

  it("builds the resume path from the event id", () => {
    expect(eventResumePath("0f0")).toBe("/v1/admin/switches/maintenance/events/0f0");
  });
});

describe("the banner", () => {
  const draft = bannerDraftOf(banner);

  it("has its times on the clock in Saudi Arabia, wherever the admin sits", () => {
    expect(draft).toEqual({ message, startsAt: "2026-11-05T18:00", endsAt: "2026-11-05T21:30" });
    expect(bannerBodyOf(draft, message)).toEqual(banner);
    expect(bannerDraftOf(null)).toEqual({
      message: { ar: "", en: "" },
      startsAt: "",
      endsAt: "",
    });
  });

  it("opens a message in one language as it was written", () => {
    const one = { ...banner, message: { ar: "Back at 5.", en: "Back at 5." } };
    expect(bannerDraftOf(one).message).toEqual({ ar: "", en: "Back at 5." });
  });

  it("needs a start and an end that comes after it", () => {
    const wrongStart = "console.questify.invalid.startsAt";
    const wrongEnd = "console.questify.invalid.endsAt";
    expect(bannerFaults(draft)).toEqual({});
    expect(bannerFaults(bannerDraftOf(null))).toEqual({ startsAt: wrongStart, endsAt: wrongEnd });
    expect(bannerFaults({ ...draft, endsAt: draft.startsAt })).toEqual({ endsAt: wrongEnd });
    expect(bannerFaults({ ...draft, startsAt: "2026-13-45T99:99" })).toEqual({
      startsAt: wrongStart,
    });
    expect(bannerBodyOf({ ...draft, startsAt: "" }, message)).toBeUndefined();
    expect(bannerBodyOf({ ...draft, endsAt: "2026-11-05T17:00" }, message)).toBeUndefined();
  });

  it("shows from its start until just before its end", () => {
    const at = (time: string) => bannerState(banner, Date.parse(time));
    expect(at("2026-11-05T14:59:59Z")).toBe("soon");
    expect(at(banner.startsAt)).toBe("on");
    expect(at("2026-11-05T18:29:59Z")).toBe("on");
    expect(at(banner.endsAt)).toBe("over");
  });
});

describe("reading the tab", () => {
  it("accepts the API's shape and refuses another", () => {
    const view = { maintenance: { global: null, events: [] }, banner: null };
    expect(readNotices(view)).toEqual(view);
    expect(readNotices({ maintenance: null })).toBeUndefined();
  });
});
