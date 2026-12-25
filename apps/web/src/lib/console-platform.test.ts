import { HEALTH_COUNT_CAP, type HealthFact, type HealthTile } from "@questify/shared";
import { describe, expect, it } from "vitest";
import {
  ageText,
  cappedCount,
  factValue,
  readAdminAccounts,
  readAdminSessions,
  readHealthView,
  readPlatformNumbers,
  saidOf,
  topicsOf,
  worstFirst,
} from "#src/lib/console-platform.ts";
import { translatorFor } from "#src/lib/language.ts";

const en = translatorFor("en");
const ar = translatorFor("ar");
const named = (
  key: HealthFact["key"],
  kind: HealthFact["kind"],
  value: HealthFact["value"],
): HealthFact => ({ key, kind, value });
const fact = (kind: HealthFact["kind"], value: HealthFact["value"]) => named("queued", kind, value);
const said = (part: HealthTile) => saidOf(part).map(({ key }) => key);

describe("a wait in its largest whole unit", () => {
  it("steps from seconds to minutes, hours and days at the boundaries", () => {
    expect(ageText(en, 59, "en")).toBe("59 s");
    expect(ageText(en, 60, "en")).toBe("1 min");
    expect(ageText(en, 3599, "en")).toBe("59 min");
    expect(ageText(en, 3600, "en")).toBe("1 h");
    expect(ageText(en, 86_399, "en")).toBe("23 h");
    expect(ageText(en, 86_400 * 2 + 5, "en")).toBe("2 d");
  });

  it("uses Western digits with Arabic units", () => {
    expect(ageText(ar, 125, "ar")).toBe("2 د");
    expect(ageText(ar, 7200, "ar")).toBe("2 س");
  });
});

describe("the order of the system's parts", () => {
  it("puts what is wrong on top and keeps the rest as it came", () => {
    const parts = [
      { key: "database", state: "ok" },
      { key: "push", state: "warning" },
      { key: "sms", state: "ok" },
      { key: "email", state: "down" },
      { key: "events", state: "warning" },
    ] as const;
    expect(worstFirst(parts).map(({ key }) => key)).toEqual([
      "email",
      "push",
      "events",
      "database",
      "sms",
    ]);
  });
});

const sms = (promo: number): HealthTile => ({
  key: "sms",
  state: "ok",
  reasons: [],
  figure: named("deliveredPercent", "percent", 98),
  facts: [named("smsSetUp", "setup", 1), named("promoSetUp", "setup", promo)],
});

describe("what a part of the system says in one line", () => {
  const email: HealthTile = {
    key: "email",
    state: "down",
    reasons: ["oldest", "notSetUp"],
    figure: named("queued", "count", 23),
    facts: [
      named("oldest", "seconds", 30_786),
      named("stuck", "count", 0),
      named("alertEmailSetUp", "setup", 0),
      named("emailBackupSetUp", "setup", 0),
    ],
  };

  it("is what is wrong and by how much, then its main figure, also when that is 0", () => {
    expect(said(email)).toEqual(["oldest", "alertEmailSetUp", "queued"]);
    expect(said({ ...email, reasons: [], figure: named("queued", "count", 0) })).toEqual([
      "queued",
    ]);
  });

  it("never says the same figure twice, nor one that is not the reason", () => {
    const slow = named("databaseMs", "millis", 1900);
    expect(
      said({ key: "database", state: "warning", reasons: ["slow"], figure: slow, facts: [] }),
    ).toEqual(["databaseMs"]);
    const facts = [named("iosSetUp", "setup", 1), named("androidSetUp", "setup", 0)];
    expect(said({ ...email, reasons: ["notSetUp"], facts })).toEqual(["androidSetUp", "queued"]);
  });

  it("says that offers cannot go out by text message, also while the codes do", () => {
    expect(said(sms(0))).toEqual(["promoSetUp", "deliveredPercent"]);
    expect(said(sms(1))).toEqual(["deliveredPercent"]);
  });
});

describe("the platform's numbers by topic", () => {
  it("shows every number once, a zero too", () => {
    const topics = topicsOf({
      organizers: { active: 1, pending: 2, paused: 3 },
      events: { draft: 4, scheduled: 5, live: 6, ended: 7, archived: 0, suspended: 8 },
      players: { active: 9, banned: 10, joinedWeek: 11 },
      staff: { accounts: 12, admins: 13 },
      activity: { playersInLiveEvents: 14, entriesHour: 15 },
    });
    expect(topics).toHaveLength(5);
    const values = topics.flatMap(({ figures }) => figures.map(([, value]) => value));
    expect(values.toSorted((a, b) => a - b)).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15,
    ]);
  });
});

describe("a capped count", () => {
  it("shows the cap as a lower bound and anything below it as is", () => {
    expect(cappedCount(HEALTH_COUNT_CAP - 1, "en")).toBe("10,000");
    expect(cappedCount(HEALTH_COUNT_CAP, "en")).toBe("10,000+");
    expect(cappedCount(HEALTH_COUNT_CAP + 50, "ar")).toBe("10,000+");
    expect(cappedCount(0, "en")).toBe("0");
    expect(cappedCount(100_001, "en", 100_001)).toBe("100,000+");
  });
});

describe("a fact's value", () => {
  it("reads a set-up flag, a missing wait, a percent and a time in words", () => {
    expect(factValue(en, fact("setup", 1), "en")).toBe("Set up");
    expect(factValue(en, fact("setup", 0), "en")).toBe("Not set up");
    expect(factValue(ar, fact("setup", 0), "ar")).toBe("غير مفعّل");
    expect(factValue(en, fact("seconds", null), "en")).toBe("None");
    expect(factValue(en, fact("seconds", 600), "en")).toBe("10 min");
    expect(factValue(en, fact("percent", 87), "en")).toBe("87%");
    expect(factValue(en, fact("percent", null), "en")).toBe("None");
    expect(factValue(en, fact("millis", 12), "en")).toBe("12 ms");
    expect(factValue(en, fact("count", 10_001), "en")).toBe("10,000+");
    expect(factValue(en, fact("text", "M0037"), "en")).toBe("M0037");
    expect(factValue(en, fact("time", "2026-11-02T12:15:00.000Z"), "en")).toMatch(/2 Nov 2026/);
  });
});

describe("the readers of the platform answers", () => {
  it("answer undefined for a body that is not the expected shape", () => {
    for (const read of [
      readHealthView,
      readPlatformNumbers,
      readAdminAccounts,
      readAdminSessions,
    ]) {
      expect(read({ unexpected: true })).toBeUndefined();
      expect(read(null)).toBeUndefined();
    }
  });

  it("read the accounts and sessions lists", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    expect(
      readAdminAccounts({
        admins: [
          {
            id,
            email: "a@questify.test",
            status: "active",
            createdAt: "2026-11-02T10:00:00.000Z",
            sessions: 1,
            lastSeenAt: null,
          },
        ],
      }),
    ).toHaveLength(1);
    expect(readAdminSessions({ sessions: [] })).toEqual([]);
  });
});
