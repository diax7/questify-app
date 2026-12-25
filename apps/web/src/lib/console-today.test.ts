import type { ConsoleOverview } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { QUEUE_PLACES } from "#src/lib/console-nav.ts";
import {
  QUEUE_NAMES,
  aheadText,
  byDay,
  dayTitle,
  isNear,
  momentText,
  oldSince,
  queuesOf,
  readToday,
  stampText,
  systemText,
} from "#src/lib/console-today.ts";

type Queues = ConsoleOverview["queues"];

const AT = "2026-12-24T09:00:00.000Z";
const NOW = Date.parse(AT);
const NONE = { count: 0, oldestAt: null };
const since = (count: number, oldestAt: string | null) => ({ count, oldestAt });

const queues = (some: Partial<Queues> = {}): Queues => ({
  activation: NONE,
  features: NONE,
  invitations: NONE,
  reports: { ...NONE, urgent: 0 },
  flags: NONE,
  tickets: NONE,
  readiness: { ...NONE, nextAt: null },
  content: NONE,
  ...some,
});
const linesOf = (some: Partial<Queues>) => queuesOf({ at: AT, queues: queues(some) });
/** The queues with something in them, in the order Today shows them. */
const order = (some: Partial<Queues>) =>
  linesOf(some).flatMap(({ queue, count }) => (count === 0 ? [] : [queue]));

describe("queuesOf", () => {
  it("puts the queue that has waited longest first, and one without a time last", () => {
    expect(
      order({
        content: since(2, null),
        tickets: since(1, "2026-12-24T08:00:00.000Z"),
        activation: since(3, "2026-12-22T08:00:00.000Z"),
      }),
    ).toEqual(["activation", "tickets", "content"]);
  });

  it("puts urgent and overdue reports before everything, then events that start within a day", () => {
    const some = {
      activation: since(3, "2026-12-01T08:00:00.000Z"),
      reports: { ...since(4, "2026-12-24T08:00:00.000Z"), urgent: 1 },
      readiness: { ...since(2, null), nextAt: "2026-12-25T08:00:00.000Z" },
    };
    expect(order(some)).toEqual(["reports", "readiness", "activation"]);
    const calm = { ...some.reports, urgent: 0, dueAt: "2026-12-24T09:30:00.000Z" };
    const overdue = { ...calm, dueAt: "2026-12-24T08:30:00.000Z" };
    expect(order({ ...some, reports: overdue })).toEqual(["reports", "readiness", "activation"]);
    const later = { ...some.readiness, nextAt: "2026-12-26T08:00:00.000Z" };
    expect(order({ ...some, readiness: later, reports: calm })).toEqual([
      "activation",
      "reports",
      "readiness",
    ]);
  });

  it("says one fact per queue: since when it is overdue, the next start, or the oldest", () => {
    const reports = { ...since(4, "2026-12-23T08:00:00.000Z"), urgent: 2 };
    const some = {
      reports: { ...reports, dueAt: "2026-12-24T08:00:00.000Z" },
      readiness: { ...since(1, null), nextAt: "2026-12-27T08:00:00.000Z" },
      flags: since(6, "2026-12-23T08:00:00.000Z"),
      content: since(1, null),
    };
    expect(linesOf(some).slice(0, 4)).toEqual([
      {
        queue: "reports",
        count: 4,
        urgent: true,
        fact: { kind: "overdue", at: some.reports.dueAt },
      },
      { queue: "flags", count: 6, urgent: false, fact: { kind: "oldest", at: reports.oldestAt } },
      {
        queue: "readiness",
        count: 1,
        urgent: false,
        fact: { kind: "next", at: some.readiness.nextAt },
      },
      { queue: "content", count: 1, urgent: false, fact: null },
    ]);
    // Still in time, or from a server that does not say: how old the oldest is.
    const inTime = { ...reports, dueAt: "2026-12-24T10:00:00.000Z" };
    for (const said of [inTime, reports]) {
      expect(linesOf({ reports: said })[0]?.fact).toEqual({ kind: "oldest", at: reports.oldestAt });
    }
  });

  it("has all eight, also with nothing in them, and every queue has a name and a page", () => {
    const lines = linesOf({ flags: since(1, null) });
    expect(lines.map(({ count }) => count)).toEqual([1, 0, 0, 0, 0, 0, 0, 0]);
    expect(lines.map(({ queue }) => queue).toSorted()).toEqual(
      Object.keys(QUEUE_PLACES).toSorted(),
    );
    expect(Object.keys(QUEUE_NAMES).toSorted()).toEqual(Object.keys(QUEUE_PLACES).toSorted());
  });
});

describe("systemText", () => {
  type State = "ok" | "warning" | "down";
  const PARTS = ["database", "events", "push", "sms", "email", "background"] as const;
  const health = (...states: State[]) =>
    PARTS.map((key, at) => ({ key, state: states[at] ?? ("ok" as const) }));

  it("says how many parts are down and how many need a look", () => {
    const mixed = health("warning", "down", "warning");
    expect(systemText(mixed, "en")).toBe("1 down, 2 to check");
    expect(systemText(mixed, "ar")).toBe("عطل واحد، 2 للمتابعة");
    expect(systemText(health("down", "down"), "ar")).toBe("عطلان");
    expect(systemText(health("down", "down", "down"), "ar")).toBe("3 أعطال");
    expect(systemText(health("ok", "warning"), "en")).toBe("1 to check");
  });

  it("says nothing when all is well, and that nobody knows when it could not be read", () => {
    expect(systemText(health(), "en")).toBeNull();
    expect(systemText(undefined, "en")).toBe("Couldn't load");
  });
});

describe("an overview whose server could not read every part", () => {
  const { readiness, content, ...read } = queues({ flags: since(1, null) });
  const said = { at: AT, queues: read, activity: [] };
  const parts = { live: null, soon: null, content: null, health: null };

  it("is read without them, and never shows a queue as empty that nobody has looked at", () => {
    const today = readToday({ ...said, parts });
    expect(today).toMatchObject({ queues: { flags: { count: 1 } }, activity: [] });
    expect(today?.live).toBeUndefined();
    const lines = queuesOf({ at: AT, queues: read });
    expect(lines.slice(0, 4).map(({ queue, count }) => [queue, count])).toEqual([
      ["flags", 1],
      ["readiness", null],
      ["content", null],
      ["activation", 0],
    ]);
  });

  it("is read whole from a server that names no parts, and not at all when a count is missing", () => {
    const whole = {
      ...said,
      queues: { ...read, readiness, content },
      live: [],
      liveTotal: 0,
      soon: [],
      health: [],
    };
    expect(readToday(whole)).toEqual(whole);
    expect(readToday({ ...whole, queues: {} })).toBeNull();
  });

  it("says since when a part is old once it is two minutes behind the answer", () => {
    const last = "2026-12-24T08:40:00.000Z";
    const some = { ...parts, live: "2026-12-24T08:59:00.000Z", soon: last };
    expect(oldSince({ at: AT, parts: some }, "live")).toBeNull();
    expect(oldSince({ at: AT, parts: some }, "soon")).toBe(last);
    expect(oldSince({ at: AT, parts: some }, "health")).toBeNull();
    expect(oldSince({ at: AT }, "live")).toBeNull();
  });
});

describe("momentText", () => {
  it("shows the time of today and the day of any other, by the calendar in Saudi Arabia", () => {
    expect(momentText("2026-12-24T20:00:00.000Z", NOW, "en")).toBe("23:00");
    expect(momentText("2026-12-24T21:30:00.000Z", NOW, "en")).toBe("25 Dec");
    expect(momentText("2026-12-22T09:00:00.000Z", NOW, "ar")).toBe("22 ديسمبر");
  });
});

describe("stampText", () => {
  it("says the day and the time by the calendar in Saudi Arabia, with its year only when it is another one", () => {
    expect(stampText("2026-12-22T09:14:00.000Z", NOW, "en")).toBe("22 Dec, 12:14");
    expect(stampText("2026-12-21T21:30:00.000Z", NOW, "ar")).toBe("22 ديسمبر، 00:30");
    expect(stampText("2025-12-22T09:14:00.000Z", NOW, "en")).toBe("22 Dec 2025, 12:14");
  });
});

describe("dayTitle", () => {
  it("says today and yesterday, by the calendar in Saudi Arabia", () => {
    expect(dayTitle("2026-12-23T21:30:00.000Z", NOW, "en")).toBe("Today");
    expect(dayTitle("2026-12-23T20:30:00.000Z", NOW, "en")).toBe("Yesterday");
    expect(dayTitle("2026-12-23T20:30:00.000Z", NOW, "ar")).toBe("أمس");
  });

  it("names any other day, with its year only when it is another one", () => {
    expect(dayTitle("2026-12-22T09:00:00.000Z", NOW, "en")).toBe("22 December");
    expect(dayTitle("2026-12-22T09:00:00.000Z", NOW, "ar")).toBe("22 ديسمبر");
    expect(dayTitle("2025-12-24T09:00:00.000Z", NOW, "en")).toBe("24 December 2025");
  });

  it("names the day while the page does not know the time yet", () => {
    expect(dayTitle(AT, null, "en")).toBe("24 December 2026");
  });
});

describe("byDay", () => {
  it("puts what happened under its day in Saudi Arabia and keeps the order", () => {
    const moments = ["2026-12-23T22:00:00Z", "2026-12-23T21:00:00Z", "2026-12-23T20:59:00Z"];
    expect(byDay(moments, (at) => at).map(({ items }) => items)).toEqual([
      moments.slice(0, 2),
      moments.slice(2),
    ]);
  });
});

describe("isNear", () => {
  const now = Date.parse("2026-12-24T12:00:00Z");
  it("holds for a start within three days, and for one that should have been", () => {
    expect(isNear("2026-12-27T12:00:00Z", now)).toBe(true);
    expect(isNear("2026-12-24T09:00:00Z", now)).toBe(true);
  });

  it("does not hold for a later one", () => {
    expect(isNear("2026-12-27T12:01:00Z", now)).toBe(false);
  });
});

describe("aheadText", () => {
  it("counts days by the calendar, not by hours, with Western digits", () => {
    expect(aheadText("2026-12-24T15:00:00.000Z", NOW, "en")).toBe("18:00");
    expect(aheadText("2026-12-24T21:30:00.000Z", NOW, "en")).toBe("Tomorrow");
    expect(aheadText("2026-12-27T06:00:00.000Z", NOW, "en")).toBe("In 3 days");
    expect(aheadText("2026-12-27T06:00:00.000Z", NOW, "ar")).toMatch(/3/);
    expect(aheadText("2026-12-24T21:30:00.000Z", NOW, "ar")).toBe("غدًا");
  });

  it("shows a start that has just passed as a time, not as a day behind", () => {
    expect(aheadText("2026-12-24T08:00:00.000Z", NOW, "en")).toBe("11:00");
  });
});
