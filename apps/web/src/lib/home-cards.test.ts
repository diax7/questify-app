import { describe, expect, it } from "vitest";
import type { EventStatus, EventView } from "#src/lib/events.ts";
import {
  NOW_MOST,
  OPEN_EVENT,
  homeCards,
  newsOf,
  ownedBy,
  stepWithout,
  type OwnedEvent,
} from "#src/lib/home-cards.ts";
import { CONTROL } from "#src/lib/overview.ts";
import type { Membership } from "#src/lib/staff-api.ts";

const NOW = Date.parse("2026-12-24T12:00:00Z");

const event = (id: string, statusNow: EventStatus, from: string, to: string): OwnedEvent => ({
  event: {
    id,
    name: { ar: null, en: id },
    statusNow,
    startsAt: `2026-${from}T10:00:00Z`,
    endsAt: `2026-${to}T20:00:00Z`,
    timezone: "Asia/Riyadh",
  },
  organizerId: "o",
  organizerName: "Coast",
  owner: true,
  readOnly: false,
});
const shown = (events: readonly OwnedEvent[]) =>
  homeCards(events, NOW).map(({ when, of }) => `${when} ${of.event.id}`);

describe("the cards of Home", () => {
  it("are the event that runs, the next and the last", () => {
    expect(
      shown([
        event("gala", "ended", "12-01", "12-02"),
        event("older", "archived", "10-01", "10-02"),
        event("fair", "live", "12-23", "12-26"),
        event("spring", "draft", "12-30", "12-31"),
        event("eve", "scheduled", "12-28", "12-29"),
      ]),
    ).toEqual(["now fair", "next eve", "last gala"]);
  });

  it("put the event that ends first in front, and list only a few", () => {
    const live = [4, 3, 2, 1].map((n) => event(`e${n}`, "live", "12-20", `12-2${4 + n}`));
    expect(shown(live)).toEqual(["now e1", "now e2", "now e3"]);
    expect(NOW_MOST).toBe(3);
  });

  it("show a draft whose dates have passed only when nothing else is to come", () => {
    const old = event("old", "draft", "11-01", "11-02");
    const older = event("older", "draft", "09-01", "09-02");
    expect(shown([old, older])).toEqual(["next old"]);
    expect(shown([old, event("soon", "draft", "12-30", "12-31")])).toEqual(["next soon"]);
  });

  it("are none without an event", () => {
    expect(shown([])).toEqual([]);
  });
});

describe("whose events they are", () => {
  const MEMBER: Membership = {
    organizerId: "o",
    organizerName: "Coast",
    role: "editor",
    eventScope: null,
    suspension: null,
    legalPending: [],
  };
  const SUSPENDED = { reason: "Late papers", since: "2026-12-01T08:00:00.000Z" };
  const events = [
    { id: "fair", suspension: null },
    { id: "gala", suspension: SUSPENDED },
  ] as EventView[];
  const standing = (membership: Membership) =>
    ownedBy(membership, events).map(({ event: of, readOnly }) => [of.suspension, readOnly]);

  it("names the organizer, and whether this person owns it", () => {
    expect(ownedBy({ ...MEMBER, role: "owner" }, events)[0]).toMatchObject({
      organizerId: "o",
      organizerName: "Coast",
      owner: true,
    });
    expect(ownedBy(MEMBER, events)[0]?.owner).toBe(false);
  });

  it("shuts the event that is suspended, and all of them when the organizer is", () => {
    expect(standing(MEMBER)).toEqual([
      [null, false],
      [SUSPENDED, true],
    ]);
    expect(standing({ ...MEMBER, suspension: SUSPENDED })).toEqual([
      [SUSPENDED, true],
      [SUSPENDED, true],
    ]);
  });

  it("lets nothing be changed while documents wait for the owner, and calls no event suspended for it", () => {
    const legalPending = [{ document: "organizer_terms", version: "2" }] as const;
    expect(standing({ ...MEMBER, legalPending })[0]).toEqual([null, true]);
  });

  it("knows an older API that names no suspension", () => {
    const older = [{ id: "fair" }] as EventView[];
    expect(ownedBy(MEMBER, older)[0]?.readOnly).toBe(false);
  });
});

const readiness = (status: "done" | "blocking") => ({
  status: "draft",
  items: [
    { key: "dates", line: "dates.set", status: "done", count: 0 },
    {
      key: "quests",
      line: status === "done" ? "quests.ready" : "quests.none",
      status,
      count: 0,
    },
  ],
  counts: { done: 1, warning: 0, blocking: 1 },
});

const place = (rank: number, username: string | null) => ({
  rank,
  enrollmentId: `e${rank}`,
  player: { username, avatar: "fox" },
});

describe("what a card says", () => {
  const OWNER = { owner: true, readOnly: false } as const;

  it("is the Inbox's own number while the event runs, without the people who ask to join", () => {
    const inbox = {
      tickets: { question: 2, problem: 0, prize: 1, report_player: 0 },
      withQuestify: 5,
      joinRequests: { pending: 3, private: true },
      submissions: 4,
      flags: 0,
    };
    const editor = { statusNow: "live", owner: false, readOnly: false } as const;
    expect(newsOf("now", editor, inbox)).toEqual({
      ready: null,
      waiting: 7,
      winners: [],
      step: CONTROL,
    });
  });

  it("is how far the checklist is, with its next line as the button", () => {
    const news = newsOf("next", { statusNow: "draft", ...OWNER }, readiness("blocking"));
    expect(news?.ready).toMatchObject({ done: 1, total: 2 });
    expect(news?.step.path).toBe("/quests?new=1");
  });

  it("opens the event when its checklist leaves nothing to do", () => {
    const news = newsOf("next", { statusNow: "draft", ...OWNER }, readiness("done"));
    expect(news?.step).toBe(OPEN_EVENT);
  });

  it("leads to no change where the server takes none: the event's page before it, the report after it", () => {
    const shut = { owner: true, readOnly: true } as const;
    const next = newsOf("next", { statusNow: "draft", ...shut }, readiness("blocking"));
    expect(next?.ready).toMatchObject({ done: 1, total: 2 });
    expect(next?.step).toBe(OPEN_EVENT);
    const last = newsOf("last", { statusNow: "ended", ...shut }, { state: "open", places: [] });
    expect(last?.step.path).toBe("/analytics/report");
  });

  it("is the results' next step after the end: the owner's, or the report", () => {
    const results = { state: "open", places: [] };
    const step = (owner: boolean) =>
      newsOf("last", { statusNow: "ended", owner, readOnly: false }, results)?.step.path;
    expect([step(true), step(false)]).toEqual(["/prizes", "/analytics/report"]);
    const archived = { statusNow: "archived", ...OWNER } as const;
    expect(newsOf("last", archived, results)?.step.path).toBe("/analytics/report");
  });

  it("names the first three after the end, in their order", () => {
    const places = [place(1, "sara"), place(2, null), place(3, "badr"), place(4, "noor")];
    const ended = { statusNow: "ended", ...OWNER } as const;
    const winners = newsOf("last", ended, { state: "revealed", places })?.winners;
    expect(winners?.map(({ player }) => player.username)).toEqual(["sara", null, "badr"]);
  });

  it("is nothing for an answer of another shape", () => {
    const of = { statusNow: "live", ...OWNER } as const;
    expect(newsOf("now", of, {})).toBeUndefined();
    expect(newsOf("next", of, { items: "none" })).toBeUndefined();
    expect(newsOf("last", of, null)).toBeUndefined();
  });
});

describe("a card's button without its read", () => {
  it("is always the control room for the event that runs", () => {
    expect([stepWithout("now", "loading"), stepWithout("now", "failed")]).toEqual([
      CONTROL,
      CONTROL,
    ]);
  });

  it("keeps its place empty while the read is on its way, and opens the event when that failed", () => {
    for (const when of ["next", "last"] as const) {
      expect([stepWithout(when, "loading"), stepWithout(when, "failed")]).toEqual([
        null,
        OPEN_EVENT,
      ]);
    }
  });
});
