import { describe, expect, it } from "vitest";
import { resultsSoon, statusOf } from "#src/event/results-soon.ts";

const at = (statusNow: string, more: Partial<Parameters<typeof resultsSoon>[0]> = {}) =>
  resultsSoon({ event: { statusNow }, finale: null, rankingOn: true, ...more });

describe("the results of an event", () => {
  it("are to come from its end until they are out, for everybody", () => {
    expect(["scheduled", "live", "ended", "archived"].filter((status) => at(status))).toEqual([
      "ended",
      "archived",
    ]);
    expect(at("ended", { finale: { place: 2 } })).toBe(false);
    expect(at("ended", { finale: { place: null } })).toBe(false);
  });

  it("are not waited for where there is no ranking", () => {
    expect(at("ended", { rankingOn: false })).toBe(false);
  });
});

const NOW = Date.parse("2026-12-26T20:00:00Z");
/** An answer about an event that ends at this hour of the same evening. */
const said = (statusNow: string, end = 21) => ({
  statusNow,
  endsAt: `2026-12-26T${end}:00:00Z`,
});

describe("how an event stands", () => {
  it("is not known while nobody has said anything of it", () => {
    expect(statusOf([undefined, null], NOW)).toBeUndefined();
  });

  it("is over as soon as one answer knows of an end before its time", () => {
    expect(statusOf([said("live")], NOW)).toBe("live");
    expect(statusOf([said("live"), said("ended", 19)], NOW)).toBe("over");
    expect(statusOf([said("archived", 19), said("live")], NOW)).toBe("over");
  });

  it("is over by the clock, unless a later end was named meanwhile", () => {
    expect(statusOf([said("live", 20)], NOW)).toBe("over");
    expect(statusOf([said("live", 20), said("live", 22)], NOW)).toBe("live");
    expect(statusOf([{ statusNow: "live", endsAt: null }], NOW)).toBe("live");
  });

  it("is before the start until one answer says that it runs", () => {
    expect(statusOf([said("scheduled")], NOW)).toBe("before");
    expect(statusOf([said("scheduled"), said("live")], NOW)).toBe("live");
  });
});
