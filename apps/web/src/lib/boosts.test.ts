import { describe, expect, it } from "vitest";
import {
  blankBoost,
  boostBodyOf,
  boostDraftOf,
  boostProblems,
  boostStateOf,
  boostsInOrder,
  boostsOf,
  refusedBoost,
} from "#src/lib/boosts.ts";

const BOOST = {
  id: "b1",
  categoryId: "c1",
  category: { ar: null, en: "Stage" },
  multiplier: 2,
  startsAt: "2030-11-01T07:00:00.000Z",
  endsAt: "2030-11-01T07:30:00.000Z",
  rehearsal: false,
  editable: true,
  paid: 0,
};

const problems = (draft: Parameters<typeof boostProblems>[0]) =>
  boostProblems(draft, "Asia/Riyadh");
const refusal = (...issues: string[]) => refusedBoost({ details: { issues } });
const at = (id: string, startsAt: string, endsAt: string) => ({ ...BOOST, id, startsAt, endsAt });

describe("the Boosts page (T-307)", () => {
  it("reads the list, and refuses another shape", () => {
    expect(boostsOf({ boosts: [BOOST] })).toEqual([BOOST]);
    expect(boostsOf({ boosts: [{ ...BOOST, paid: "0" }] })).toBeUndefined();
    expect(boostsOf({})).toBeUndefined();
  });

  it("refuses a boost with any one field of the wrong type, and takes a null name", () => {
    const wrong: Record<string, unknown> = {
      id: 1,
      categoryId: null,
      category: { ar: 1, en: null },
      multiplier: "2",
      startsAt: 0,
      endsAt: null,
      rehearsal: "no",
      editable: 1,
      paid: null,
    };
    for (const [key, value] of Object.entries(wrong)) {
      expect(boostsOf({ boosts: [{ ...BOOST, [key]: value }] })).toBeUndefined();
    }
    expect(boostsOf({ boosts: [{ ...BOOST, category: { ar: null, en: "x" } }] })).toHaveLength(1);
    expect(boostsOf({ boosts: [{ ...BOOST, category: { ar: "س", en: null } }] })).toHaveLength(1);
    expect(boostsOf({ boosts: [{ ...BOOST, category: { ar: "س" } }] })).toBeUndefined();
    expect(boostsOf({ boosts: [{ ...BOOST, category: null }] })).toBeUndefined();
    expect(boostsOf({ boosts: [null] })).toBeUndefined();
    expect(boostsOf({ boosts: [] })).toEqual([]);
    expect(boostsOf({ boosts: "x" })).toBeUndefined();
    expect(boostsOf(null)).toBeUndefined();
  });

  it("says where a boost stands", () => {
    expect(boostStateOf(BOOST, Date.parse("2030-11-01T06:59:00Z"))).toBe("scheduled");
    expect(boostStateOf(BOOST, Date.parse("2030-11-01T07:00:00Z"))).toBe("running");
    expect(boostStateOf(BOOST, Date.parse("2030-11-01T07:30:00Z"))).toBe("ended");
  });

  it("sends now as null, a start read in the event's zone, and checks the fields first", () => {
    const now = blankBoost("c1");
    expect(boostBodyOf(now, "Asia/Riyadh")).toEqual({
      categoryId: "c1",
      startsAt: null,
      minutes: 30,
    });
    const later = boostDraftOf(BOOST, "Asia/Riyadh");
    expect(later).toEqual({
      categoryId: "c1",
      when: { later: true, local: "2030-11-01T10:00" },
      minutes: "30",
    });
    expect(boostBodyOf(later, "Asia/Riyadh")).toEqual({
      categoryId: "c1",
      startsAt: "2030-11-01T07:00:00.000Z",
      minutes: 30,
    });
    expect(problems(now)).toEqual([]);
    expect(problems({ ...now, categoryId: "" })).toEqual(["categoryId"]);
    expect(problems({ ...now, when: { later: true, local: "" } })).toEqual(["startsAt"]);
    for (const minutes of ["", " ", "0", "1441", "1.5", "ten"]) {
      expect(problems({ ...now, minutes })).toEqual(["minutes"]);
    }
    expect(problems({ categoryId: "", when: { later: true, local: "x" }, minutes: "0" })).toEqual([
      "categoryId",
      "startsAt",
      "minutes",
    ]);
  });

  it("knows the field a refusal is about, and leaves the others to the API's words", () => {
    expect(refusal("outside_event")).toEqual(["startsAt"]);
    expect(refusal("category", "minutes")).toEqual(["categoryId", "minutes"]);
    expect(refusal("boost")).toEqual([]);
    expect(refusedBoost({ code: "boost_overlap" })).toEqual([]);
  });

  it("puts what runs first, then what comes next, then the latest that is over", () => {
    const boosts = [
      at("old", "2030-11-01T01:00:00Z", "2030-11-01T02:00:00Z"),
      at("next", "2030-11-01T09:00:00Z", "2030-11-01T10:00:00Z"),
      at("last", "2030-11-01T03:00:00Z", "2030-11-01T04:00:00Z"),
      at("now", "2030-11-01T07:00:00Z", "2030-11-01T08:00:00Z"),
      at("soon", "2030-11-01T08:30:00Z", "2030-11-01T08:40:00Z"),
    ];
    const order = boostsInOrder(boosts, Date.parse("2030-11-01T07:10:00Z"));
    expect(order.map(({ id }) => id)).toEqual(["now", "soon", "next", "last", "old"]);
  });
});
