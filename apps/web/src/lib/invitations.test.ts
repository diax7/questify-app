import { describe, expect, it } from "vitest";
import {
  canAsk,
  countText,
  eventRefusalText,
  invitationsOpen,
  invitedWords,
  NEW_REQUEST,
  readCampaigns,
  requestBody,
  requestProblems,
  requestRefusalText,
  riyadhTime,
  waits,
  wholeNumber,
} from "#src/lib/invitations.ts";
import { translatorFor } from "#src/lib/language.ts";

const en = translatorFor("en");
const ar = translatorFor("ar");

const campaign = {
  id: "44444444-4444-4444-8444-444444444444",
  state: "sending",
  endReason: null,
  cityId: "sa-jeddah",
  interests: ["tech"],
  history: "recent",
  size: 500,
  sendAfter: null,
  cap: 400,
  sendAt: "2026-10-28T09:00:00+00:00",
  note: null,
  requestedAt: "2026-10-27T09:00:00+00:00",
  decidedAt: "2026-10-27T10:00:00+00:00",
  startedAt: "2026-10-28T09:00:05+00:00",
  finishedAt: null,
  publishedAt: null,
  counts: { sent: { atLeast: 390 }, opened: { fewerThan: 10 }, joined: null },
};

const refusal = (code: string, details: object) => ({
  code,
  message: { ar: "رسالة الخادم", en: "Server message" },
  details,
});

describe("readCampaigns", () => {
  it("reads the switch and the requests as the API sends them", () => {
    expect(readCampaigns({ enabled: true, campaigns: [campaign] })?.campaigns[0]?.state).toBe(
      "sending",
    );
    expect(readCampaigns({ enabled: false, campaigns: [] })).toEqual({
      enabled: false,
      campaigns: [],
    });
  });

  it.each([
    ["no body", undefined],
    ["no switch", { campaigns: [] }],
    [
      "an exact count, which an organizer never gets",
      {
        enabled: true,
        campaigns: [{ ...campaign, counts: { ...campaign.counts, sent: 391 } }],
      },
    ],
    ["a player", { enabled: true, campaigns: [{ ...campaign, players: ["a"] }] }],
  ])("refuses %s", (_name, body) => {
    expect(readCampaigns(body)).toBeUndefined();
  });
});

describe("invitationsOpen", () => {
  it("links to the page only when the list was read and the switch is on", () => {
    expect(invitationsOpen({ ok: true, status: 200, body: { enabled: true, campaigns: [] } })).toBe(
      true,
    );
    expect(
      invitationsOpen({ ok: true, status: 200, body: { enabled: false, campaigns: [] } }),
    ).toBe(false);
  });

  it("hides the link when the list could not be read", () => {
    expect(invitationsOpen({ ok: false, status: 404, body: undefined })).toBe(false);
    expect(invitationsOpen({ ok: false, status: 0, body: undefined })).toBe(false);
    expect(invitationsOpen({ ok: true, status: 200, body: { enabled: true } })).toBe(false);
    expect(invitationsOpen({ ok: true, status: 200, body: undefined })).toBe(false);
  });
});

describe("countText", () => {
  it("says fewer than 10, the rounded floor with a plus, or that nothing is published yet", () => {
    expect(countText({ fewerThan: 10 }, "en", en)).toBe("Fewer than 10");
    expect(countText({ atLeast: 120 }, "en", en)).toBe("120+");
    expect(countText({ atLeast: 1200 }, "en", en)).toBe("1,200+");
    expect(countText(null, "en", en)).toBe("Not published yet");
  });

  it("uses Western digits in Arabic", () => {
    expect(countText({ fewerThan: 10 }, "ar", ar)).toBe("أقل من 10");
    expect(countText({ atLeast: 120 }, "ar", ar)).toBe("120 أو أكثر");
  });
});

describe("wholeNumber", () => {
  it.each([
    ["50", 50],
    [" 100000 ", 100_000],
    ["0", 0],
  ])("reads %j as %d", (text, number) => {
    expect(wholeNumber(text)).toBe(number);
  });

  it.each(["", "5.5", "-3", "1e3", "abc", "12345678", "٥٠"])("refuses %j", (text) => {
    expect(wholeNumber(text)).toBeNaN();
  });
});

describe("a new request", () => {
  const typed = { ...NEW_REQUEST, size: 50 };

  it("builds the smallest request: only a size, everything else open", () => {
    expect(requestProblems(typed)).toEqual([]);
    expect(requestBody(typed)).toEqual({
      cityId: null,
      interests: [],
      history: "none",
      size: 50,
      sendAfter: null,
    });
  });

  it("carries whom it is for and reads the earliest send as Riyadh time", () => {
    const whole = {
      cityId: "sa-riyadh",
      interests: ["tech", "music"],
      history: "own",
      size: 1200,
      sendAfter: "2026-11-02T10:30",
    } as const;
    expect(requestProblems(whole)).toEqual([]);
    expect(requestBody(whole)).toEqual({ ...whole, sendAfter: "2026-11-02T07:30:00.000Z" });
  });

  it("starts without a number, and that is what is missing", () => {
    expect(requestProblems(NEW_REQUEST)).toEqual(["size"]);
  });

  it.each([49, 100_001, 75.5, Number.NaN])("refuses the size %d", (size) => {
    expect(requestProblems({ ...typed, size })).toEqual(["size"]);
  });

  it("accepts both ends of the size range", () => {
    expect(requestProblems({ ...typed, size: 100_000 })).toEqual([]);
  });

  it.each(["next week", "2026-02-30T10:00"])("refuses the send time %j", (sendAfter) => {
    expect(requestProblems({ ...typed, sendAfter })).toEqual(["sendAfter"]);
  });
});

/** Whether the owner can ask, while these requests stand on the page. */
function asksWith(enabled: boolean, ...states: readonly string[]): boolean | undefined {
  const list = readCampaigns({
    enabled,
    campaigns: states.map((state) => ({ ...campaign, state })),
  });
  return list === undefined ? undefined : canAsk(list);
}

describe("what the owner can still do", () => {
  it.each([
    ["requested", true],
    ["approved", true],
    ["sending", false],
    ["sent", false],
    ["cancelled", false],
    ["refused", false],
  ] as const)("a request that is %s can be taken back: %s", (state, back) => {
    expect(waits({ state })).toBe(back);
  });

  it("asks again once the last request is over, one at a time", () => {
    expect(asksWith(true)).toBe(true);
    expect(asksWith(true, "sent", "refused", "cancelled")).toBe(true);
    expect(asksWith(true, "requested", "sent")).toBe(false);
    expect(asksWith(true, "approved")).toBe(false);
    expect(asksWith(true, "sending")).toBe(false);
  });

  it("asks for nothing while Questify does not offer invitations", () => {
    expect(asksWith(false, "sent")).toBe(false);
  });
});

describe("invitedWords", () => {
  const known = {
    cities: [{ id: "sa-jeddah", name: { ar: "جدة", en: "Jeddah" } }],
    interests: [
      { id: "tech", name: { ar: "التقنية", en: "Technology" } },
      { id: "music", name: { ar: "الموسيقى", en: "Music" } },
    ],
  };

  const anybody: Parameters<typeof invitedWords>[0] = {
    cityId: null,
    interests: [],
    history: "none",
  };

  it("names the city and the interests in the page's language", () => {
    const asked = { ...anybody, cityId: "sa-jeddah", interests: ["tech", "music"] };
    expect(invitedWords(asked, known, "en", en)).toBe("Jeddah, Technology, Music");
    expect(invitedWords(asked, known, "ar", ar)).toBe("جدة، التقنية، الموسيقى");
  });

  it("says who counts when neither is chosen, and never hides what it cannot name", () => {
    expect(invitedWords(anybody, known, "en", en)).toBe("Anyone");
    expect(invitedWords({ ...anybody, history: "own" }, known, "en", en)).toBe(
      "People who joined another of your events",
    );
    const gone = { ...anybody, cityId: "sa-old", interests: ["gone"] };
    expect(invitedWords(gone, known, "en", en)).toBe("sa-old, gone");
  });
});

describe("eventRefusalText", () => {
  it.each([
    ["not_public", "“Who can find it” to Everyone"],
    ["not_running", "scheduled or live"],
    ["ends_soon", "at least 24 hours"],
    ["link_off", "joining by link"],
    ["guest_list_only", "guest list only"],
    ["email_domains", "email from certain domains"],
  ])("explains the event reason %s in English", (reason, words) => {
    expect(eventRefusalText(refusal("event_not_eligible", { reason }), en)).toContain(words);
  });

  it("explains it in Arabic too", () => {
    expect(eventRefusalText(refusal("event_not_eligible", { reason: "ends_soon" }), ar)).toContain(
      "24 ساعة",
    );
  });

  it("names the language and the reason of a name the SMS cannot carry", () => {
    expect(
      eventRefusalText(refusal("event_name", { language: "ar", reason: "looks_like_phone" }), en),
    ).toBe("The event's Arabic name can't go in a text message: it looks like a phone number.");
    expect(
      eventRefusalText(refusal("event_name", { language: "en", reason: "looks_like_address" }), ar),
    ).toContain("الإنجليزي");
  });

  it("says nothing about other answers or an unknown reason", () => {
    expect(eventRefusalText(refusal("owner_only", {}), en)).toBeUndefined();
    expect(eventRefusalText(refusal("event_not_eligible", { reason: "x" }), en)).toBeUndefined();
    expect(
      eventRefusalText(refusal("event_name", { language: "fr", reason: "looks_like_phone" }), en),
    ).toBeUndefined();
    expect(eventRefusalText(undefined, en)).toBeUndefined();
  });
});

describe("requestRefusalText", () => {
  it("adds what to do after a refused name", () => {
    const text = requestRefusalText(
      refusal("event_name", { language: "en", reason: "control_characters" }),
      en,
    );
    expect(text).toBe(
      "The event's English name can't go in a text message: it has hidden characters. Change the name, then ask again.",
    );
  });

  it("explains an event the invitations cannot cover, and leaves every other answer to the API", () => {
    expect(requestRefusalText(refusal("event_not_eligible", { reason: "link_off" }), en)).toContain(
      "joining by link",
    );
    expect(requestRefusalText(refusal("owner_only", {}), en)).toBeUndefined();
    expect(requestRefusalText(undefined, en)).toBeUndefined();
  });
});

describe("riyadhTime", () => {
  it("names the zone and keeps Western digits", () => {
    expect(riyadhTime("2026-10-28T06:00:00Z", "en")).toContain("09:00");
    expect(riyadhTime("2026-10-28T06:00:00Z", "en")).toContain("Riyadh time");
    expect(riyadhTime("2026-10-28T06:00:00Z", "ar")).toContain("بتوقيت الرياض");
    expect(riyadhTime("2026-10-28T06:00:00Z", "ar")).toMatch(/09:00/);
  });
});
