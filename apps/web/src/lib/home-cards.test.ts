import { describe, expect, it } from "vitest";
import type { EventStatus } from "#src/lib/events.ts";
import {
  NOW_MOST,
  OPEN_EVENT,
  homeCards,
  newsOf,
  stepWithout,
  type OwnedEvent,
} from "#src/lib/home-cards.ts";
import { CONTROL } from "#src/lib/overview.ts";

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
  it("is the Inbox's own number while the event runs, without the people who ask to join", () => {
    const inbox = {
      tickets: { question: 2, problem: 0, prize: 1, report_player: 0 },
      withQuestify: 5,
      joinRequests: { pending: 3, private: true },
      submissions: 4,
      flags: 0,
    };
    expect(newsOf("now", { statusNow: "live", owner: false }, inbox)).toEqual({
      ready: null,
      waiting: 7,
      winners: [],
      step: CONTROL,
    });
  });

  it("is how far the checklist is, with its next line as the button", () => {
    const news = newsOf("next", { statusNow: "draft", owner: true }, readiness("blocking"));
    expect(news?.ready).toMatchObject({ done: 1, total: 2 });
    expect(news?.step.path).toBe("/quests?new=1");
  });

  it("opens the event when its checklist leaves nothing to do", () => {
    const news = newsOf("next", { statusNow: "draft", owner: true }, readiness("done"));
    expect(news?.step).toBe(OPEN_EVENT);
  });

  it("is the results' next step after the end: the owner's, or the report", () => {
    const results = { state: "open", places: [] };
    const step = (owner: boolean) =>
      newsOf("last", { statusNow: "ended", owner }, results)?.step.path;
    expect([step(true), step(false)]).toEqual(["/prizes", "/analytics/report"]);
    const archived = { statusNow: "archived", owner: true } as const;
    expect(newsOf("last", archived, results)?.step.path).toBe("/analytics/report");
  });

  it("names the first three after the end, in their order", () => {
    const places = [place(1, "sara"), place(2, null), place(3, "badr"), place(4, "noor")];
    const ended = { statusNow: "ended", owner: true } as const;
    const winners = newsOf("last", ended, { state: "revealed", places })?.winners;
    expect(winners?.map(({ player }) => player.username)).toEqual(["sara", null, "badr"]);
  });

  it("is nothing for an answer of another shape", () => {
    const of = { statusNow: "live", owner: true } as const;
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
