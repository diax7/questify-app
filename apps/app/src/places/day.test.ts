import { describe, expect, it } from "vitest";
import { offerOf } from "#src/event/agenda.ts";
import { movedSince, remembered } from "#src/places/agenda-memory.ts";
import {
  dayName,
  dayTitle,
  dayToShow,
  daysOf,
  lineOf,
  minutesOf,
  phaseOf,
  withSeat,
} from "#src/places/day.ts";
import { aSession } from "#src/testing/sessions.ts";

const zone = "Asia/Riyadh";
const at = (time: string) => Date.parse(time);

// 16:30, 18:30 and 23:30 on the 24th in Riyadh; 00:30 is already the 25th there.
const wells = aSession("2026-12-24T13:30:00Z");
const falcons = aSession("2026-12-24T15:30:00Z");
const parade = aSession("2026-12-24T20:30:00Z");
const late = aSession("2026-12-24T21:30:00Z");
const days = daysOf([falcons, late, parade, wells], zone);

describe("the days of an agenda", () => {
  it("are the event's own days, each from its first hour to its last", () => {
    expect(days.map(({ day }) => day)).toEqual(["2026-12-24", "2026-12-25"]);
    expect(days[0]?.sessions).toEqual([wells, falcons, parade]);
    expect(daysOf([], zone)).toEqual([]);
  });

  it("begin with the one that still has something to come", () => {
    expect(dayToShow(days, at("2026-12-20T00:00:00Z"))).toBe("2026-12-24");
    expect(dayToShow(days, at("2026-12-24T21:00:00Z"))).toBe("2026-12-24");
    expect(dayToShow(days, at("2026-12-24T21:30:00Z"))).toBe("2026-12-25");
    expect(dayToShow(days, at("2027-01-01T00:00:00Z"))).toBe("2026-12-25");
    expect(dayToShow([], 0)).toBeUndefined();
  });

  it("have a short name in both languages, with Western digits", () => {
    expect(dayName("2026-12-24", "en")).toBe("Thu 24");
    expect(dayName("2026-12-24", "ar")).toMatch(/^الخميس.* 24$/u);
    expect(dayTitle("2026-12-24", "en")).toBe("Thursday 24 December");
    expect(dayTitle("2026-12-24", "ar")).toMatch(/^الخميس.* 24 ديسمبر$/u);
  });
});

const line = (now: string, today = true) =>
  lineOf(days[0]!, { now: at(now), zone, today }).map(({ phase, hour, gap, lamp }) =>
    [phase, hour, gap, lamp ? "lamp" : ""].join(" ").trim(),
  );

describe("a day as a line of hours", () => {
  it("knows what is over, what is on and how long nothing is", () => {
    expect(line("2026-12-24T15:45:00Z")).toEqual([
      "past 16:30 0",
      "now 18:30 60",
      "later 23:30 240",
    ]);
  });

  it("has its lamp before the next session while nothing is on, on this day only", () => {
    expect(line("2026-12-24T15:00:00Z")).toEqual([
      "past 16:30 0",
      "later 18:30 60 lamp",
      "later 23:30 240",
    ]);
    expect(line("2026-12-24T12:00:00Z")[0]).toBe("later 16:30 0 lamp");
    expect(line("2026-12-23T12:00:00Z", false)[0]).toBe("later 16:30 0");
    expect(line("2026-12-24T21:30:00Z").every((stop) => stop.startsWith("past"))).toBe(true);
  });

  it("says an hour once for sessions that begin together, and counts the gap from the last to end", () => {
    const long = aSession("2026-12-24T13:30:00Z", { endsAt: "2026-12-24T15:20:00Z" });
    const together = daysOf([wells, long, falcons], zone)[0]!;
    const stops = lineOf(together, { now: 0, zone, today: false });
    expect(stops.map(({ hour }) => hour)).toEqual(["16:30", null, "18:30"]);
    expect(stops.map(({ gap }) => gap)).toEqual([0, 0, 10]);
  });

  it("ends a session the moment its time is up", () => {
    expect(phaseOf(wells, at(wells.endsAt))).toBe("past");
    expect(phaseOf(wells, at(wells.startsAt))).toBe("now");
    expect(minutesOf(wells)).toBe(60);
  });
});

describe("a session that has moved since the player last looked", () => {
  const before = remembered([wells, falcons]);

  it("is told apart by its time first, then by its place", () => {
    const later = { ...wells, startsAt: "2026-12-24T14:00:00Z" };
    const moved = { ...falcons, place: { ar: "البوابة", en: "Lantern gate" } };
    expect(movedSince(before, [later, moved, parade])).toEqual({
      [wells.id]: "time",
      [falcons.id]: "place",
    });
  });

  it("has not moved when only its time is written another way or a name was added", () => {
    const same = { ...wells, startsAt: "2026-12-24T13:30:00+00:00" };
    const named = remembered([{ ...falcons, place: { ar: null, en: "Sky deck" } }]);
    expect(movedSince(before, [same])).toEqual({});
    expect(movedSince(named, [falcons])).toEqual({});
    expect(movedSince({}, [wells])).toEqual({});
  });
});

describe("a seat that was just taken or given back", () => {
  const free = aSession("2026-12-24T17:15:00Z", {
    access: "registration",
    status: "available",
    seats: 16,
    seatsLeft: 6,
  });

  it("is seen at once, on its own session only", () => {
    const taken = withSeat([wells, free], free.id, true);
    expect(taken[0]).toBe(wells);
    expect(offerOf(free)).toBe("register");
    expect(taken.map(offerOf)).toEqual(["none", "cancel"]);
    expect(taken[1]?.seatsLeft).toBe(5);
    const back = withSeat(taken, free.id, false);
    expect(back[1]).toEqual(free);
  });
});
