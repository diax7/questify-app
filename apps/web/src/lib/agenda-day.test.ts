import type { TeamSession } from "@questify/shared";
import { describe, expect, it } from "vitest";
import {
  agendaDays,
  clockAt,
  dayOf,
  depthOf,
  drawnHours,
  emptyPlaces,
  firstDay,
  hoursOf,
  localAt,
  minuteOf,
  momentOf,
  nextStart,
  openOn,
  phaseOf,
  readClock,
  stopsOf,
  stretchesOf,
  timedOf,
  type EventClock,
} from "#src/lib/agenda-day.ts";
import { teamSession } from "#src/lib/agenda.test-data.ts";

/** Three evenings in Riyadh, from four in the afternoon to one in the morning. */
const CLOCK: EventClock = {
  zone: "Asia/Riyadh",
  dayStartHour: 4,
  startsAt: "2026-12-23T13:00:00.000Z",
  endsAt: "2026-12-25T22:00:00.000Z",
};

const at = (local: string): string => new Date(`${local}:00+03:00`).toISOString();
const session = (id: string, from: string, to: string): TeamSession =>
  teamSession({ id, startsAt: at(from), endsAt: at(to) });

describe("readClock", () => {
  it("reads when the event runs, and nothing out of another answer", () => {
    const { zone: timezone, ...rest } = CLOCK;
    expect(readClock({ event: { timezone, ...rest, name: {} } })).toEqual(CLOCK);
    expect(readClock({ event: { timezone } })).toBeUndefined();
    expect(readClock(undefined)).toBeUndefined();
  });
});

describe("the days of an agenda", () => {
  it("counts what starts past midnight to the evening it belongs to", () => {
    expect(dayOf(at("2026-12-24T00:30"), CLOCK)).toBe("2026-12-23");
    expect(dayOf(at("2026-12-24T04:00"), CLOCK)).toBe("2026-12-24");
  });

  it("has every evening of the event, and a day outside it that something stands on", () => {
    expect(agendaDays([], CLOCK)).toEqual(["2026-12-23", "2026-12-24", "2026-12-25"]);
    expect(agendaDays([session("a", "2026-12-28T18:00", "2026-12-28T19:00")], CLOCK)).toEqual([
      "2026-12-23",
      "2026-12-24",
      "2026-12-25",
      "2026-12-28",
    ]);
  });

  it("opens on the date itself when the event starts at midnight", () => {
    const whole = { ...CLOCK, startsAt: at("2026-12-23T00:00"), endsAt: at("2026-12-23T23:59") };
    expect(agendaDays([], whole)).toEqual(["2026-12-23"]);
  });

  it("names only the days of a season that have something", () => {
    const season = { ...CLOCK, endsAt: at("2027-03-01T00:00") };
    expect(agendaDays([session("a", "2027-01-08T18:00", "2027-01-08T19:00")], season)).toEqual([
      "2027-01-08",
    ]);
  });

  it("opens today, else the first day with something to come, else the first with anything", () => {
    const sessions = [
      session("a", "2026-12-24T18:00", "2026-12-24T19:00"),
      session("b", "2026-12-25T18:00", "2026-12-25T19:00"),
    ];
    const days = agendaDays(sessions, CLOCK);
    const first = (now: string, all = sessions) => firstDay(days, all, CLOCK, Date.parse(at(now)));
    expect(first("2026-12-23T12:00")).toBe("2026-12-23");
    expect(first("2026-12-24T01:00")).toBe("2026-12-23");
    expect(first("2026-12-01T12:00")).toBe("2026-12-24");
    expect(first("2027-02-01T12:00")).toBe("2026-12-24");
    expect(first("2027-02-01T12:00", [])).toBe("2026-12-23");
    expect(firstDay([], [], CLOCK, 0)).toBeUndefined();
  });
});

/** The hours that are drawn of an empty day of an event that runs from one moment to another. */
const usual = (from: string, to: string) =>
  hoursOf([], "2026-12-24", { ...CLOCK, startsAt: at(from), endsAt: at(to) });

describe("the hours of a day", () => {
  const EVENING = "2026-12-24";
  const talk = session("talk", "2026-12-24T18:30", "2026-12-24T19:15");
  const late = session("late", "2026-12-25T00:30", "2026-12-25T01:30");

  it("puts the sessions of one evening in order, past midnight too", () => {
    expect(timedOf([late, talk], EVENING, CLOCK)).toEqual([
      { session: talk, from: 1110, to: 1155 },
      { session: late, from: 1470, to: 1530 },
    ]);
    expect(clockAt(1470)).toBe("00:30");
    expect(localAt(EVENING, 1470)).toBe("2026-12-25T00:30");
  });

  it("draws the event's usual hours, and further where a session needs it", () => {
    expect(hoursOf([], EVENING, CLOCK)).toEqual({ from: 16 * 60, to: 25 * 60 });
    expect(hoursOf(timedOf([late], EVENING, CLOCK), EVENING, CLOCK)).toEqual({
      from: 16 * 60,
      to: 26 * 60,
    });
    const early = session("early", "2026-12-24T10:15", "2026-12-24T11:00");
    expect(hoursOf(timedOf([early], EVENING, CLOCK), EVENING, CLOCK).from).toBe(10 * 60);
  });

  it("draws every hour of an event that is open from the morning until after midnight", () => {
    const long = { from: 10 * 60, to: 25 * 60 };
    expect(usual("2026-12-23T10:00", "2026-12-26T01:00")).toEqual(long);
    const longest = { from: 4 * 60, to: 27 * 60 };
    expect(usual("2026-12-23T04:00", "2026-12-26T03:00")).toEqual(longest);
  });

  it("draws fourteen hours from eight of a day that never closes", () => {
    const day = { from: 8 * 60, to: 22 * 60 };
    expect(usual("2026-12-23T00:00", "2026-12-25T23:59")).toEqual(day);
    expect(usual("2026-12-23T00:00", "2026-12-25T18:00")).toEqual(day);
    // It ends at the hour it began with, two days later.
    expect(usual("2026-12-23T10:00", "2026-12-25T10:00")).toEqual(day);
    expect(usual("2026-12-23T04:00", "2026-12-26T04:00")).toEqual(day);
  });

  it("draws the sessions' own hours of a day the event no longer has", () => {
    const outside = session("out", "2026-12-28T18:00", "2026-12-28T19:00");
    const timed = timedOf([outside], "2026-12-28", CLOCK);
    expect(hoursOf(timed, "2026-12-28", CLOCK)).toEqual({ from: 18 * 60, to: 19 * 60 });
  });

  describe("with three empty hours in a row and more", () => {
    const morning = session("m", "2026-12-24T10:00", "2026-12-24T10:45");
    const timed = timedOf([morning, talk], EVENING, CLOCK);
    const hours = hoursOf(timed, EVENING, CLOCK);
    const folded = stretchesOf(hours, timed, []);
    const open = stretchesOf(hours, timed, [660]);
    const plain = { folds: false, folded: false };

    it("folds each of them into one line", () => {
      expect(folded).toEqual([
        { from: 600, to: 660, ...plain },
        { from: 660, to: 1080, folds: true, folded: true },
        { from: 1080, to: 1200, ...plain },
        { from: 1200, to: 1500, folds: true, folded: true },
      ]);
      expect(drawnHours(folded)).toEqual([600, 1080, 1140]);
      // An hour, half of one for the line, two hours, and half of one again.
      expect(depthOf(folded, 1110)).toBe(2);
      expect(depthOf(folded, 1500)).toBe(4);
    });

    it("keeps the line over the hours that come out from under it", () => {
      expect(open.map((one) => one.folded)).toEqual([false, false, false, true]);
      expect(drawnHours(open)).toEqual([600, 660, 720, 780, 840, 900, 960, 1020, 1080, 1140]);
      // What ends at eleven ends over the line, and what starts then starts under it.
      expect(depthOf(open, 660, true)).toBe(1);
      expect(depthOf(open, 660)).toBe(1.5);
      expect(depthOf(open, 1080)).toBe(8.5);
    });

    it("has this moment in the middle of the line from the first folded minute to the last", () => {
      expect(momentOf(folded, 659)).toEqual({ at: 59 / 60, folded: false });
      expect(momentOf(folded, 660)).toEqual({ at: 1.25, folded: true });
      expect(momentOf(folded, 1079)).toEqual({ at: 1.25, folded: true });
      expect(momentOf(folded, 1080)).toEqual({ at: 1.5, folded: false });
      expect(momentOf(open, 660)).toEqual({ at: 1.5, folded: false });
    });
  });

  it("folds nothing on a day that has nothing yet", () => {
    const hours = hoursOf([], EVENING, CLOCK);
    expect(stretchesOf(hours, [], [])).toEqual([{ ...hours, folds: false, folded: false }]);
  });

  it("leaves every free half hour or more to press, inside the event's own hours", () => {
    const timed = timedOf([talk], EVENING, CLOCK);
    const stretches = [{ from: 18 * 60, to: 20 * 60, folds: false, folded: false }];
    expect(emptyPlaces(stretches, timed, openOn(EVENING, CLOCK))).toEqual([
      { from: 1080, to: 1110 },
      { from: 1155, to: 1200 },
    ]);
    const [first, last] = ["2026-12-23", "2026-12-26"] as const;
    const before = [{ from: 900, to: 1020, folds: false, folded: false }];
    expect(emptyPlaces(before, [], openOn(first, CLOCK))).toEqual([{ from: 960, to: 1020 }]);
    expect(emptyPlaces(stretches, [], openOn(last, CLOCK))).toEqual([]);
  });

  it("shows every gap of the evening on the narrow page's line", () => {
    const next = session("next", "2026-12-24T19:20", "2026-12-24T20:00");
    const stops = stopsOf(timedOf([talk, next, late], EVENING, CLOCK), EVENING, CLOCK);
    expect(stops.map((stop) => (stop.kind === "gap" ? stop.gap : stop.timed.session.id))).toEqual([
      "talk",
      "next",
      { from: 1200, to: 1470 },
      "late",
    ]);
    expect(stops[2]).toEqual({ kind: "gap", gap: { from: 1200, to: 1470 } });
  });

  it("is one gap on a day without anything, as long as the event is open on it", () => {
    expect(stopsOf([], "2026-12-23", CLOCK)).toEqual([
      { kind: "gap", gap: { from: 960, to: 1500 } },
    ]);
  });

  it("starts one more session after the last one, and the first one with the day", () => {
    expect(nextStart(timedOf([talk, late], EVENING, CLOCK), EVENING, CLOCK)).toBe(
      localAt(EVENING, minuteOf(EVENING, late.endsAt, CLOCK.zone)),
    );
    expect(nextStart([], EVENING, CLOCK)).toBe("2026-12-24T16:00");
    const closing = session("closing", "2026-12-25T23:00", "2026-12-26T01:00");
    expect(nextStart(timedOf([closing], "2026-12-25", CLOCK), "2026-12-25", CLOCK)).toBe(
      "2026-12-25T16:00",
    );
  });

  it("knows what is over and what runs, and nothing while no minute counts", () => {
    const hour = { from: 1080, to: 1140 };
    expect([1000, 1080, 1139, 1140].map((now) => phaseOf(hour, now))).toEqual([
      undefined,
      "now",
      "now",
      "past",
    ]);
    expect(phaseOf(hour, null)).toBeUndefined();
  });
});
