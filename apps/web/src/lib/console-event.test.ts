import { describe, expect, it } from "vitest";
import type { ConsoleEvent } from "#src/lib/console.ts";
import {
  callsFor,
  lacksNumber,
  readEventAnswer,
  soldOf,
  type Sold,
} from "#src/lib/console-event.ts";

const VIEW: ConsoleEvent = {
  state: "activated",
  requestedAt: null,
  note: null,
  limit: { mode: "hard", value: 300 },
  players: 240,
  alerts: [80],
  addons: ["bigScreen"],
  event: {
    id: "e1",
    joinCode: "SPRING",
    name: { ar: null, en: "Spring" },
    status: "live",
    statusNow: "live",
    timezone: "Asia/Riyadh",
    startsAt: null,
    endsAt: null,
    organizer: { id: "o1", name: "Najd" },
    ownerEmail: null,
  },
};

const sold = (mode: "none" | "soft" | "hard", value: string): Sold => ({
  limit: { mode, value },
  addons: [],
});

describe("readEventAnswer", () => {
  it("gives the event, the add-ons there are and what the team can do about it", () => {
    const answer = readEventAnswer({ event: VIEW, availableAddons: ["bigScreen", 7] });
    expect(answer?.view).toBe(VIEW);
    expect(answer?.available).toEqual(["bigScreen"]);
    expect(answer?.oversight).toEqual({
      organizerId: "o1",
      suspension: null,
      organizerSuspension: null,
      grants: [],
      history: [],
    });
  });

  it.each([
    ["nothing", undefined],
    ["no list of add-ons", { event: VIEW }],
    ["an event of another shape", { event: { ...VIEW, players: "many" }, availableAddons: [] }],
    [
      "an event without its organizer's id",
      {
        event: { ...VIEW, event: { ...VIEW.event, organizer: { name: "Najd" } } },
        availableAddons: [],
      },
    ],
  ])("gives nothing for %s", (_name, body) => {
    expect(readEventAnswer(body)).toBeUndefined();
  });
});

describe("what an event was sold with", () => {
  it("shows a limit as typed, and no limit as an empty field", () => {
    expect(soldOf(VIEW).limit).toEqual({ mode: "hard", value: "300" });
    expect(soldOf({ limit: { mode: "none", value: null }, addons: [] }).limit.value).toBe("");
  });

  it("needs a number from 1 as soon as there is a limit", () => {
    expect(lacksNumber(sold("none", ""))).toBe(false);
    expect(lacksNumber(sold("soft", ""))).toBe(true);
    expect(lacksNumber(sold("hard", "0"))).toBe(true);
    expect(lacksNumber(sold("hard", "1"))).toBe(false);
  });

  it("sends nothing while nothing changed", () => {
    expect(callsFor(VIEW, soldOf(VIEW))).toEqual([]);
  });

  it("forgets the number of a limit that was taken away and put back", () => {
    const open = { ...VIEW, limit: { mode: "none", value: null } } as const;
    expect(callsFor(open, { limit: { mode: "none", value: "50" }, addons: VIEW.addons })).toEqual(
      [],
    );
  });

  it("sends the limit first, then what came, then what went", () => {
    const chosen = { limit: { mode: "soft", value: "500" }, addons: ["kiosk"] } as const;
    expect(callsFor(VIEW, chosen)).toEqual([
      { method: "PUT", path: "/v1/admin/events/e1/limit", payload: { mode: "soft", value: 500 } },
      { method: "PUT", path: "/v1/admin/events/e1/addons/kiosk" },
      { method: "DELETE", path: "/v1/admin/events/e1/addons/bigScreen" },
    ]);
  });
});
