import { DEFAULT_TERMS } from "@questify/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  changesFrame,
  fetchEventFrame,
  movesOnAt,
  type EventFacts,
  type EventFrameRequest,
} from "#src/lib/event-frame.ts";

const MISSION = {
  quest: { ar: { one: "مغامرة", many: "مغامرات" }, en: { one: "mission", many: "missions" } },
};
const EVENT = {
  name: { ar: "سوق المشي", en: "Walk Market" },
  statusNow: "live",
  startsAt: "2026-12-24T13:00:00.000Z",
  endsAt: "2026-12-24T19:00:00.000Z",
  timezone: "Asia/Riyadh",
  branding: {
    accent: null,
    banner: "11111111-1111-4111-8111-111111111111",
    logo: "22222222-2222-4222-8222-222222222222",
  },
  terms: MISSION,
  photos: true,
  suspension: { reason: "Late papers", since: "2026-12-01T08:00:00.000Z" },
};
const ACTIVATION = {
  state: "activated",
  requestedAt: null,
  note: null,
  limit: { mode: "hard", value: 300 },
  players: 12,
  alerts: [],
  addons: ["bigScreen"],
};
const ADDRESS = "http://api/v1/organizers/org-1/events/event-1";

type Answers = Readonly<Record<string, readonly [number, unknown]>>;

/** Answers by what follows the event's address: "" the event, `/activation`, `/invitation-campaigns`; 404 for the rest. */
function answering(answers: Answers) {
  const calls: { url: string; headers: Headers }[] = [];
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    calls.push({ url, headers: init?.headers as Headers });
    const [status, body] = answers[url.replace(ADDRESS, "")] ?? [404, {}];
    return new Response(body === undefined ? null : JSON.stringify(body), { status });
  }) as unknown as typeof fetch;
  return { calls, fetchImpl };
}

const request = (overrides: Partial<EventFrameRequest>): EventFrameRequest => ({
  apiOrigin: "http://api",
  organizerId: "org-1",
  eventId: "event-1",
  sessionToken: "session-token",
  forwardedFor: null,
  ...overrides,
});

const quiet = () => vi.spyOn(console, "warn").mockImplementation(() => undefined);
afterEach(() => vi.restoreAllMocks());

describe("fetchEventFrame", () => {
  it("reads the event, its standing and its invitations with the staff session", async () => {
    const { calls, fetchImpl } = answering({
      "": [200, { event: EVENT }],
      "/activation": [200, { activation: ACTIVATION }],
      "/invitation-campaigns": [200, { enabled: true, campaigns: [] }],
    });
    const frame = await fetchEventFrame(request({ fetchImpl, forwardedFor: "203.0.113.9" }));
    expect(frame.terms.quest.en.one).toBe("mission");
    expect(frame.terms.category).toEqual(DEFAULT_TERMS.category);
    expect(frame.facts).toEqual({
      name: EVENT.name,
      statusNow: "live",
      startsAt: EVENT.startsAt,
      endsAt: EVENT.endsAt,
      timezone: "Asia/Riyadh",
      banner: EVENT.branding.banner,
      logo: EVENT.branding.logo,
    });
    expect(frame.photos).toBe(true);
    expect(frame.suspension?.reason).toBe("Late papers");
    expect(frame.activation).toBe("activated");
    expect(frame.bigScreen).toBe(true);
    expect(calls.map((call) => call.url)).toEqual([
      ADDRESS,
      `${ADDRESS}/activation`,
      `${ADDRESS}/invitation-campaigns`,
    ]);
    for (const { headers } of calls) {
      expect(headers.get("cookie")).toBe("__Host-qs_session=session-token");
      expect(headers.get("x-forwarded-for")).toBe("203.0.113.9");
    }
  });

  it("leaves the Big screen out only when Questify said it is locked", async () => {
    const locked = answering({
      "": [200, { event: EVENT }],
      "/activation": [200, { activation: { ...ACTIVATION, state: "requested", addons: [] } }],
    });
    const frame = await fetchEventFrame(request({ fetchImpl: locked.fetchImpl }));
    expect([frame.activation, frame.bigScreen]).toEqual(["requested", false]);
    const unread = answering({ "": [200, { event: EVENT }] });
    const plain = await fetchEventFrame(request({ fetchImpl: unread.fetchImpl }));
    expect([plain.activation, plain.bigScreen]).toEqual([null, true]);
  });

  it("keeps the event's name, its words and its pictures when its standing could not be read", async () => {
    const { fetchImpl } = answering({ "": [200, { event: EVENT }] });
    const frame = await fetchEventFrame(request({ fetchImpl }));
    expect(frame.facts?.name).toEqual(EVENT.name);
    expect(frame.terms.quest.en.one).toBe("mission");
    expect(frame.photos).toBe(true);
    expect(frame.suspension?.reason).toBe("Late papers");
  });

  it("keeps Questify's words when the event has none, and no facts when they are not whole", async () => {
    for (const event of [
      {},
      { ...EVENT, terms: undefined, statusNow: "paused" },
      { ...EVENT, terms: undefined, startsAt: "soon" },
      { ...EVENT, terms: undefined, name: null },
    ]) {
      const { fetchImpl } = answering({ "": [200, { event }] });
      const frame = await fetchEventFrame(request({ fetchImpl }));
      expect(frame.terms).toEqual(DEFAULT_TERMS);
      expect(frame.facts).toBeNull();
    }
  });

  it("has no picture for an event without one, or with one it cannot read", async () => {
    for (const branding of [undefined, null, { accent: null }, { banner: 7, logo: 7 }]) {
      const { fetchImpl } = answering({ "": [200, { event: { ...EVENT, branding } }] });
      const frame = await fetchEventFrame(request({ fetchImpl }));
      expect([frame.facts?.banner, frame.facts?.logo]).toEqual([null, null]);
    }
  });

  it("stays plain without a session, without asking the API", async () => {
    const { calls, fetchImpl } = answering({ "": [200, { event: EVENT }] });
    for (const sessionToken of [undefined, ""]) {
      const frame = await fetchEventFrame(request({ fetchImpl, sessionToken }));
      expect([frame.terms, frame.facts]).toEqual([DEFAULT_TERMS, null]);
    }
    expect(calls).toEqual([]);
  });

  it("stays plain when the event is out of reach or the API answers badly, and says so in the log", async () => {
    const warn = quiet();
    const failing = (async () => {
      throw new Error("connection refused");
    }) as unknown as typeof fetch;
    for (const fetchImpl of [
      answering({}).fetchImpl,
      answering({ "": [200, undefined] }).fetchImpl,
      failing,
    ]) {
      const frame = await fetchEventFrame(request({ fetchImpl }));
      expect([frame.terms, frame.facts, frame.invitations]).toEqual([DEFAULT_TERMS, null, false]);
    }
    expect(warn).toHaveBeenCalledWith("event frame not read: event event-1 answered 404");
    expect(warn).toHaveBeenCalledWith("event frame not read: event event-1 could not be reached");
  });

  it("escapes the ids it puts in the path", async () => {
    quiet();
    const { calls, fetchImpl } = answering({});
    await fetchEventFrame(request({ fetchImpl, eventId: "../x?y" }));
    expect(calls[0]?.url).toBe("http://api/v1/organizers/org-1/events/..%2Fx%3Fy");
  });
});

const facts = (statusNow: EventFacts["statusNow"]): EventFacts => ({
  name: { ar: null, en: "Walk Market" },
  statusNow,
  startsAt: "2026-12-24T13:00:00.000Z",
  endsAt: "2026-12-24T19:00:00.000Z",
  timezone: "Asia/Riyadh",
  banner: null,
  logo: null,
});

describe("movesOnAt", () => {
  it("is the start of a scheduled event and the end of a live one", () => {
    expect(movesOnAt(facts("scheduled"))).toBe(Date.UTC(2026, 11, 24, 13));
    expect(movesOnAt(facts("live"))).toBe(Date.UTC(2026, 11, 24, 19));
  });

  it("is never for an event that only a person moves on", () => {
    expect(
      (["draft", "ended", "archived"] as const).map((state) => movesOnAt(facts(state))),
    ).toEqual([null, null, null]);
  });
});

describe("changesFrame", () => {
  const api = "/v1/organizers/org-1/events/event-1";
  const changes = (method: string, after: string) =>
    changesFrame(api, { method, path: `${api}${after}` });

  it("is true for the event's name and times, its picture, its end, its words and its standing with Questify", () => {
    expect([
      changes("PATCH", ""),
      changes("PUT", "/branding"),
      changes("POST", "/end"),
      changes("PUT", "/terms"),
      changes("POST", "/activation"),
      changes("DELETE", "/activation"),
      changes("PATCH", "?from=form"),
    ]).toEqual([true, true, true, true, true, true, true]);
  });

  it("is false for everything inside the event, for a deleted event and for another one", () => {
    expect([
      changes("POST", "/quests"),
      changes("POST", "/activation/note"),
      changes("DELETE", ""),
      changes("PATCH", "2"),
    ]).toEqual([false, false, false, false]);
  });
});
