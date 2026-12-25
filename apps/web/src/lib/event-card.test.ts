import { MESSAGES, joinLink, parseJoinLink, type Language } from "@questify/shared";
import { describe, expect, it } from "vitest";
import {
  browserJoinPath,
  fetchCard,
  playStoreLink,
  readCard,
  seenByOrganizer,
  type CardEvent,
} from "#src/lib/event-card.ts";

const CARD = {
  event: {
    id: "8d5b3c33-1f8e-4f3a-9a2e-0b1c2d3e4f50",
    joinCode: "ABC234",
    name: { ar: "ملتقى نجد", en: "Najd Meetup" },
    venue: { ar: null, en: "Hall 3" },
    kind: "physical",
    timezone: "Asia/Riyadh",
    startsAt: "2030-11-01T06:00:00.000Z",
    endsAt: "2030-11-01T14:00:00.000Z",
    statusNow: "scheduled",
    access: "private",
    joinMethods: ["code"],
  },
  card: {
    version: "0.1",
    title: { ar: "سيرى منظّم الفعالية", en: "The event's organizer will see" },
    receives: [{ ar: "اسم المستخدم والصورة الرمزية", en: "Your username and avatar" }],
  },
};

/** What an event offers when nobody filled anything in, or when an older server names none of it. */
const NOTHING_YET = {
  organizer: null,
  prizes: [],
  rewards: [],
  hasRules: false,
  quests: null,
  sponsors: [],
  branding: { accent: null, banner: null, logo: false },
  currency: { icon: "coin" },
  welcomePoints: null,
};

type Call = { url: string; init: RequestInit | undefined };

describe("browserJoinPath", () => {
  const event: CardEvent = {
    ...CARD.event,
    statusNow: "live",
    access: "unlisted",
    joinMethods: ["link"],
  };
  it("uses the invitation language and identifies the link method for join checks", () => {
    expect(browserJoinPath(event, "ar", true)).toBe("/play/join/ABC234?via=link&lang=ar");
    expect(browserJoinPath({ ...event, statusNow: "scheduled" }, "en", true)).toBe(
      "/play/join/ABC234?via=link&lang=en",
    );
  });
  it("omits a disabled, closed, or method-restricted route", () => {
    expect(browserJoinPath(event, "en", false)).toBeNull();
    expect(browserJoinPath({ ...event, statusNow: "ended" }, "ar", true)).toBeNull();
    expect(browserJoinPath({ ...event, joinMethods: ["qr"] }, "en", true)).toBeNull();
  });
});

/** A fetch that answers once with this status, body and headers, and records what it was asked. */
function answering(status: number, body: unknown, headers: Record<string, string> = {}) {
  const calls: Call[] = [];
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    return new Response(body === undefined ? null : JSON.stringify(body), { status, headers });
  }) as unknown as typeof fetch;
  return { calls, fetchImpl };
}

const request = (
  code: string,
  fetchImpl: typeof fetch,
  forwardedFor: string | null = "203.0.113.9",
) => ({
  apiOrigin: "http://questify-api",
  code,
  forwardedFor,
  fetchImpl,
});

describe("fetchCard", () => {
  it("asks the API for the code with the visitor's address, and reads the card", async () => {
    const api = answering(200, CARD);
    expect(await fetchCard(request("ABC234", api.fetchImpl))).toEqual({
      kind: "found",
      event: CARD.event,
      card: { title: CARD.card.title, receives: CARD.card.receives, fullNameFor: null },
      invitation: NOTHING_YET,
    });
    expect(api.calls[0]?.url).toBe("http://questify-api/v1/public/events/ABC234");
    expect(new Headers(api.calls[0]?.init?.headers).get("x-forwarded-for")).toBe("203.0.113.9");
    expect(api.calls[0]?.init?.cache).toBe("no-store");
  });

  it("sends no forwarded header when the request had none", async () => {
    const api = answering(200, CARD);
    await fetchCard(request("ABC234", api.fetchImpl, null));
    expect(new Headers(api.calls[0]?.init?.headers).has("x-forwarded-for")).toBe(false);
  });

  it("asks nothing for a malformed code", async () => {
    const api = answering(200, CARD);
    for (const code of ["AB", "ABC-234", "ABCDEFGHJKMNP", "../x"]) {
      expect(await fetchCard(request(code, api.fetchImpl))).toEqual({ kind: "not_found" });
    }
    expect(api.calls).toEqual([]);
  });

  it("never follows a redirect, and times out after the given time", async () => {
    const api = answering(200, CARD);
    await fetchCard(request("ABC234", api.fetchImpl));
    expect(api.calls[0]?.init?.redirect).toBe("error");
    expect(api.calls[0]?.init?.signal).toBeInstanceOf(AbortSignal);
    expect(api.calls[0]?.init?.signal?.aborted).toBe(false);
    const slow = (async (_url: string, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
      })) as unknown as typeof fetch;
    expect(await fetchCard({ ...request("ABC234", slow), timeoutMs: 10 })).toEqual({
      kind: "unavailable",
    });
  });

  it("takes an answer that is not ok as unavailable, even with a card in it", async () => {
    expect(await fetchCard(request("ABC234", answering(503, CARD).fetchImpl))).toEqual({
      kind: "unavailable",
    });
    expect(await fetchCard(request("ABC234", answering(403, CARD).fetchImpl))).toEqual({
      kind: "unavailable",
    });
  });

  it("maps a 404, a 429 and every other failure", async () => {
    expect(
      await fetchCard(request("ABC234", answering(404, { code: "not_found" }).fetchImpl)),
    ).toEqual({
      kind: "not_found",
    });
    expect(await fetchCard(request("ABC234", answering(429, {}).fetchImpl))).toEqual({
      kind: "throttled",
      wait: null,
    });
    const wait = { code: "too_many_attempts", details: { retryAfterSeconds: 151 } };
    expect(await fetchCard(request("ABC234", answering(429, wait).fetchImpl))).toEqual({
      kind: "throttled",
      wait: 151,
    });
    for (const api of [
      answering(500, {}),
      answering(200, { event: {} }),
      answering(200, undefined),
    ]) {
      expect(await fetchCard(request("ABC234", api.fetchImpl))).toEqual({ kind: "unavailable" });
    }
    const failing = (async () => {
      throw new Error("timeout");
    }) as unknown as typeof fetch;
    expect(await fetchCard(request("ABC234", failing))).toEqual({ kind: "unavailable" });
  });
});

describe("readCard", () => {
  it("returns the event as sent and of the card only what this page says", () => {
    const read = readCard(CARD);
    expect(read?.event).toEqual(CARD.event);
    expect(read?.card).toEqual({
      title: CARD.card.title,
      receives: CARD.card.receives,
      fullNameFor: null,
    });
    expect(readCard({ ...CARD, card: { ...CARD.card, receives: [] } })?.card.receives).toEqual([]);
    expect(
      readCard({ ...CARD, event: { ...CARD.event, name: { ar: null, en: null } } }),
    ).toBeDefined();
  });

  it("reads what the event offers in the same answer, and leaves out a part that is damaged", () => {
    const offers = {
      organizer: { name: "Najd Society" },
      prizes: [
        { rankFrom: 1, rankTo: 1, kind: "item", name: { ar: "الفانوس", en: "The lantern" } },
      ],
      rewards: [
        { id: "r1", name: { ar: "قهوة", en: "Coffee" }, price: 25, section: "food", image: true },
        { id: "r2", name: "Coffee", price: 25, section: "food", image: true },
      ],
      hasRules: true,
      quests: { count: 13, points: 455, kinds: ["scan_qr", "quiz"] },
      sponsors: "none",
      branding: { accent: null, banner: "5a2a1112cdd2", logo: true },
      currency: { icon: "leaf" },
      join: { welcomePoints: 50 },
    };
    const read = readCard({ ...CARD, event: { ...CARD.event, ...offers } });
    expect(read?.invitation).toEqual({
      organizer: { name: "Najd Society" },
      prizes: offers.prizes,
      rewards: [offers.rewards[0]],
      hasRules: true,
      quests: { count: 13, points: 455, kinds: ["scan_qr", "quiz"] },
      sponsors: [],
      branding: { accent: null, banner: "5a2a1112cdd2", logo: true },
      currency: { icon: "leaf" },
      welcomePoints: 50,
    });
  });

  it("names no welcome points when joining gives none", () => {
    for (const join of [undefined, null, {}, { welcomePoints: 0 }, { welcomePoints: "50" }]) {
      const read = readCard({ ...CARD, event: { ...CARD.event, join } });
      expect(read?.invitation.welcomePoints).toBeNull();
    }
  });

  it.each([
    ["no body", null],
    ["a body that is not an object", "x"],
    ["no card", { event: CARD.event }],
    ["a card that is not an object", { ...CARD, card: "x" }],
    ["an event that is not an object", { ...CARD, event: null }],
    ["an id that is not text", { ...CARD, event: { ...CARD.event, id: 5 } }],
    ["a code that is not text", { ...CARD, event: { ...CARD.event, joinCode: null } }],
    ["a kind that is missing", { ...CARD, event: { ...CARD.event, kind: undefined } }],
    ["a time zone that is not text", { ...CARD, event: { ...CARD.event, timezone: 1 } }],
    ["an end that is not text", { ...CARD, event: { ...CARD.event, endsAt: 1 } }],
    ["a venue that is not text", { ...CARD, event: { ...CARD.event, venue: "Hall" } }],
    [
      "a venue language that is a number",
      { ...CARD, event: { ...CARD.event, venue: { ar: 1, en: null } } },
    ],
    ["a missing status", { ...CARD, event: { ...CARD.event, statusNow: undefined } }],
    ["a title that is missing a language", { ...CARD, card: { ...CARD.card, title: { ar: "x" } } }],
    [
      "a title with a null language",
      { ...CARD, card: { ...CARD.card, title: { ar: "x", en: null } } },
    ],
    ["receives that is not a list", { ...CARD, card: { ...CARD.card, receives: "x" } }],
    ["no receives", { ...CARD, card: { title: CARD.card.title } }],
  ])("refuses an answer with %s", (_name, body) => {
    expect(readCard(body)).toBeUndefined();
  });

  it.each([
    ["no event", { card: CARD.card }],
    ["a name that is not text", { ...CARD, event: { ...CARD.event, name: "Najd" } }],
    ["an unknown status", { ...CARD, event: { ...CARD.event, statusNow: "draft" } }],
    ["an unknown access", { ...CARD, event: { ...CARD.event, access: "secret" } }],
    ["a missing time", { ...CARD, event: { ...CARD.event, startsAt: undefined } }],
    [
      "a card item missing a language",
      { ...CARD, card: { ...CARD.card, receives: [{ en: "x" }] } },
    ],
  ])("refuses an answer with %s", (_name, body) => {
    expect(readCard(body)).toBeUndefined();
  });
});

describe("seenByOrganizer", () => {
  const username = MESSAGES["joinCard.username"];
  const answers = MESSAGES["joinCard.answers"];
  const linesOf = (card: Record<string, unknown>, language: Language) => {
    const read = readCard({ ...CARD, card: { ...CARD.card, receives: [username], ...card } });
    return read === undefined ? undefined : seenByOrganizer(read.card, language);
  };

  it("begins with the full name and whose eyes it is for, when the event shows it", () => {
    const notice = (audience: string) => ({ nameNotice: { audience, text: username } });
    expect(linesOf(notice("everyone"), "en")).toEqual([
      "Your full name, for everyone in the event",
      username.en,
    ]);
    expect(linesOf(notice("staff"), "ar")).toEqual([
      "اسمك الكامل، لفريق الفعالية فقط",
      username.ar,
    ]);
  });

  it("says nothing of a name the event does not show", () => {
    for (const nameNotice of [undefined, null, "everyone", { audience: "nobody" }]) {
      expect(linesOf({ nameNotice }, "en")).toEqual([username.en]);
    }
  });

  it("names the answers to what the event asks without pointing at a field", () => {
    const receives = [username, answers];
    expect(linesOf({ receives }, "en")).toEqual([
      username.en,
      "Your answers to the event's questions",
    ]);
    expect(linesOf({ receives }, "ar")).toEqual([username.ar, "إجاباتك عن أسئلة الفعالية"]);
  });
});

describe("the links", () => {
  it("adds the install referrer to the Play link, keeping its query", () => {
    const link = new URL(
      playStoreLink("https://play.google.com/store/apps/details?id=sa.questify", "abc234"),
    );
    expect(link.searchParams.get("id")).toBe("sa.questify");
    expect(link.searchParams.get("referrer")).toBe("join=ABC234");
  });

  it("copies a link the app's paste offer reads back (FR-114)", () => {
    for (const language of ["ar", "en"] as const) {
      expect(parseJoinLink(joinLink("ABC234", language))).toBe("ABC234");
    }
  });
});
