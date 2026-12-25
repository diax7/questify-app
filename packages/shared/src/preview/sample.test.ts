import { describe, expect, it } from "vitest";
import { PREVIEW_STANDINGS, sampleOf, sampleTime, textOrNull } from "./sample";

/** A three-day event in January 2027. */
const EVENT = { startsAt: "2027-01-10T14:00:00.000Z", endsAt: "2027-01-12T20:00:00.000Z" };
const BEFORE = new Date("2026-12-24T09:00:00.000Z");
const DURING = new Date("2027-01-11T09:00:00.000Z");
const LATER = new Date("2027-02-03T09:00:00.000Z");

const DAY = 86_400_000;

describe("the moment the phone stands at", () => {
  it("keeps the organizer's own dates at every standing of an event that is still ahead", () => {
    for (const standing of PREVIEW_STANDINGS) {
      const sample = sampleOf(EVENT, standing, BEFORE);
      expect(sample.at(EVENT.startsAt), standing).toBe(EVENT.startsAt);
      expect(sample.at(EVENT.endsAt), standing).toBe(EVENT.endsAt);
    }
  });

  it("says where the event is", () => {
    const status = PREVIEW_STANDINGS.map((standing) => sampleOf(EVENT, standing, BEFORE).statusNow);
    expect(status).toEqual(["scheduled", "live", "live", "live", "ended"]);
  });

  it("stands before the start, at the first moment, in the middle and at the end", () => {
    const moment = (standing: (typeof PREVIEW_STANDINGS)[number]) =>
      sampleOf(EVENT, standing, BEFORE).now;
    const [starts, ends] = [Date.parse(EVENT.startsAt), Date.parse(EVENT.endsAt)];
    expect(moment("before")).toBe(BEFORE.getTime());
    expect(moment("first")).toBe(starts);
    expect(moment("halfway")).toBe((starts + ends) / 2);
    expect(moment("after")).toBe(ends);
  });

  it("uses the real time while the event runs", () => {
    expect(sampleOf(EVENT, "first", DURING).now).toBe(DURING.getTime());
    expect(sampleOf(EVENT, "done", DURING).now).toBe(DURING.getTime());
  });

  it("moves every date by whole weeks when a countdown would run to a moment that has passed", () => {
    const again = sampleOf(EVENT, "halfway", LATER);
    const moved = Date.parse(again.at(EVENT.endsAt)) - Date.parse(EVENT.endsAt);
    expect(Date.parse(again.at(EVENT.endsAt))).toBeGreaterThan(LATER.getTime());
    expect(moved % (7 * DAY)).toBe(0);
    expect(Date.parse(again.at(EVENT.startsAt)) - Date.parse(EVENT.startsAt)).toBe(moved);
    const waiting = sampleOf(EVENT, "before", DURING);
    expect(Date.parse(waiting.at(EVENT.startsAt))).toBeGreaterThan(DURING.getTime());
    expect(waiting.now).toBeLessThan(Date.parse(waiting.at(EVENT.startsAt)));
  });

  it("never moves the dates of an event it shows as over", () => {
    expect(sampleOf(EVENT, "after", BEFORE).at(EVENT.endsAt)).toBe(EVENT.endsAt);
    expect(sampleOf(EVENT, "after", LATER).at(EVENT.endsAt)).toBe(EVENT.endsAt);
  });

  it("leaves out what is not given", () => {
    const sample = sampleOf(EVENT, "first", BEFORE);
    expect(sampleTime(sample, null)).toBeNull();
    expect(sampleTime(sample, EVENT.startsAt)).toBe(EVENT.startsAt);
    expect(textOrNull({ ar: null, en: "" })).toBeNull();
    expect(textOrNull({ ar: null, en: "Hall 2" })).toEqual({ ar: null, en: "Hall 2" });
  });
});
