import { describe, expect, it } from "vitest";
import {
  asksDatesNext,
  refusedField,
  saveQuestion,
  type SaveQuestion,
} from "#src/lib/event-form-rules.ts";
import { draftOf, type EventView } from "#src/lib/events.ts";

const EVENT: EventView = {
  id: "e1",
  joinCode: "ABC234",
  name: { ar: "ملتقى نجد", en: null },
  kind: "physical",
  venue: { ar: null, en: "Riyadh Front" },
  venuePin: null,
  venueRadiusM: 1000,
  cityId: null,
  access: "public",
  joinMethods: ["code", "qr"],
  timezone: "Asia/Riyadh",
  dayStartHour: 4,
  startsAt: "2030-11-01T06:00:00.000Z",
  endsAt: "2030-11-01T14:00:00.000Z",
  status: "scheduled",
  statusNow: "scheduled",
  ranking: true,
  rankingToday: true,
  shareQuests: true,
  meetSomeone: true,
  miniGames: true,
  community: true,
};
const DRAFT_EVENT: EventView = { ...EVENT, status: "draft", statusNow: "draft" };

const refusal = (field: unknown) => ({ code: "invalid_event", details: { field } });

describe("the field a refusal belongs under", () => {
  it("is the one the API names, with what to do about it", () => {
    expect(refusedField(refusal("endsAt"))).toEqual({ endsAt: "events.invalid.endsAt" });
    expect(refusedField(refusal("cityId"))).toEqual({ cityId: "events.invalid.cityId" });
  });

  it("is none when the form does not have that field", () => {
    expect(refusedField(refusal("cityId"), ["name", "endsAt"])).toBeUndefined();
    expect(refusedField(refusal("template"))).toBeUndefined();
  });

  it("is none for every other answer", () => {
    const others = [refusal(7), { code: "times_locked" }, { details: null }, "no", null, undefined];
    for (const body of others) {
      expect(refusedField(body)).toBeUndefined();
    }
  });
});

describe("what a save must confirm first", () => {
  const live: EventView = { ...EVENT, status: "live", statusNow: "live" };
  const base = draftOf(EVENT);
  const cases: readonly [string, Parameters<typeof saveQuestion>, SaveQuestion | null][] = [
    ["nothing changed", [base, EVENT], null],
    ["access changed", [{ ...base, access: "private" }, EVENT], "access"],
    ["zone changed on a scheduled event", [{ ...base, timezone: "Asia/Dubai" }, EVENT], "dates"],
    ["start changed on a live event", [{ ...base, startsAt: "2030-11-01T10:00" }, live], "dates"],
    ["end changed on a live event", [{ ...base, endsAt: "2030-11-01T18:00" }, live], "dates"],
    [
      "times changed on a draft",
      [{ ...draftOf(DRAFT_EVENT), startsAt: "2030-11-01T10:00" }, DRAFT_EVENT],
      null,
    ],
    [
      "access and times changed: access first",
      [{ ...base, access: "private", startsAt: "2030-11-01T10:00" }, EVENT],
      "access",
    ],
    ["only the name changed", [{ ...base, nameEn: "New" }, EVENT], null],
  ];
  it.each(cases)("%s", (_name, args, expected) => {
    expect(saveQuestion(...args)).toBe(expected);
  });
});

describe("whether the access answer leads to the times question", () => {
  const base = draftOf(EVENT);
  const moved = { ...base, access: "private" as const, startsAt: "2030-11-01T10:00" };
  const cases: readonly [string, Parameters<typeof asksDatesNext>, boolean][] = [
    ["access asked, times moved", ["access", moved, EVENT], true],
    ["access asked, times kept", ["access", { ...base, access: "private" }, EVENT], false],
    ["dates already asked", ["dates", moved, EVENT], false],
    ["nothing asked", [null, moved, EVENT], false],
    ["no draft", ["access", null, EVENT], false],
    ["no event", ["access", moved, null], false],
    ["a draft event never moves times", ["access", moved, DRAFT_EVENT], false],
  ];
  it.each(cases)("%s", (_name, args, expected) => {
    expect(asksDatesNext(...args)).toBe(expected);
  });
});
