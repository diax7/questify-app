import { describe, expect, it } from "vitest";
import {
  consoleOverviewAnswerSchema,
  consoleOverviewSchema,
  type ConsoleOverview,
} from "@questify/shared";

const ID = "11111111-1111-4111-8111-111111111111";
const AT = "2026-12-24T09:00:00.000Z";
const none = { count: 0, oldestAt: null };
const organizer = { id: ID, name: "Oasis Events" };

const overview: ConsoleOverview = {
  at: AT,
  queues: {
    activation: { count: 2, oldestAt: AT },
    features: none,
    invitations: none,
    reports: { count: 1, oldestAt: AT, urgent: 1, dueAt: AT },
    flags: none,
    tickets: none,
    readiness: { count: 1, oldestAt: null, nextAt: AT },
    content: none,
  },
  live: [
    {
      id: ID,
      name: { ar: "سوق الليل", en: null },
      organizer,
      players: 12,
      limit: null,
      entriesHour: 40,
      endsAt: AT,
    },
  ],
  liveTotal: 1,
  soon: [{ id: ID, name: { ar: null, en: "Night Market" }, organizer, startsAt: AT, open: 3 }],
  health: [{ key: "database", state: "ok" }],
  activity: [{ id: "9", at: AT, action: "event.suspend", event: null, organizer }],
};

describe("the console overview", () => {
  it("reads an answer, and one a newer server has added to", () => {
    expect(consoleOverviewSchema.parse(overview)).toEqual(overview);
    const newer = {
      ...overview,
      weather: "clear",
      queues: { ...overview.queues, refunds: none, flags: { ...none, urgent: 2 } },
    };
    expect(consoleOverviewSchema.parse(newer)).toEqual(overview);
  });

  it("reads a server that does not say yet when the first report is due", () => {
    const { dueAt: _dueAt, ...reports } = overview.queues.reports;
    const older = { ...overview, queues: { ...overview.queues, reports } };
    expect(consoleOverviewSchema.parse(older)).toEqual(older);
  });

  it("reads an answer whose parts have a time, and only the server's own shape reads one without a part", () => {
    const parts = { live: AT, soon: null, content: AT, health: AT };
    const { soon: _soon, ...rest } = overview;
    const { readiness: _readiness, ...queues } = overview.queues;
    const whole = { ...overview, parts: { ...parts, soon: AT } };
    const unread = { ...rest, queues, parts };
    for (const shape of [consoleOverviewSchema, consoleOverviewAnswerSchema]) {
      expect(shape.parse(whole)).toEqual(whole);
    }
    expect(consoleOverviewAnswerSchema.parse(unread)).toEqual(unread);
    expect(consoleOverviewSchema.safeParse(unread).success).toBe(false);
    // What gives no times cannot say what is missing either.
    expect(consoleOverviewAnswerSchema.safeParse(overview).success).toBe(false);
  });

  it.each([
    [
      "a queue that is missing",
      { ...overview, queues: { ...overview.queues, tickets: undefined } },
    ],
    ["a count below zero", { ...overview, liveTotal: -1 }],
    ["a state nobody knows", { ...overview, health: [{ key: "database", state: "tired" }] }],
  ])("refuses %s", (_what, broken) => {
    expect(consoleOverviewSchema.safeParse(broken).success).toBe(false);
  });
});
