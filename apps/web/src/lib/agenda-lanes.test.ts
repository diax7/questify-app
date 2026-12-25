import type { TeamSession } from "@questify/shared";
import { describe, expect, it } from "vitest";
import {
  clashesOf,
  columnsOf,
  laneOf,
  lanesOf,
  placeOfLane,
  placesOf,
  samePlace,
} from "#src/lib/agenda-lanes.ts";
import { teamSession } from "#src/lib/agenda.test-data.ts";

const HALL = { ar: "القاعة الكبرى", en: "Main hall" };
const TENT = { ar: "خيمة الصقور", en: "Falcon tent" };

const inPlace = (id: string, { ar, en }: Readonly<{ ar: string | null; en: string | null }>) =>
  teamSession({ id, placeAr: ar, placeEn: en });

const timed = (session: TeamSession, from: number, to: number) => ({ session, from, to });

describe("places", () => {
  it("knows a place again by either of its names, however it is typed", () => {
    expect(samePlace(HALL, { ar: null, en: " main HALL " })).toBe(true);
    expect(samePlace(HALL, { ar: "القاعة الكبرى", en: null })).toBe(true);
    expect(samePlace(HALL, TENT)).toBe(false);
    expect(samePlace({ ar: null, en: null }, { ar: "", en: "" })).toBe(false);
  });

  it("lists each place once with both its names, and no place at all not", () => {
    expect(
      placesOf([{ ar: null, en: "Main hall" }, TENT, HALL, { ar: null, en: " " }, TENT]),
    ).toEqual([HALL, TENT]);
  });
});

describe("lanes", () => {
  it("gives every place of the agenda a lane, also on a day that leaves it empty", () => {
    const [talk, walk] = [inPlace("talk", HALL), inPlace("walk", TENT)];
    const lanes = lanesOf([talk, walk], [timed(walk, 0, 60)]);
    expect(lanes.map(({ en }) => en)).toEqual(["Main hall", "Falcon tent"]);
    expect(laneOf(lanes, walk)).toBe(1);
  });

  it("puts what has no place yet into a lane of its own, at the end", () => {
    const [talk, lost] = [inPlace("talk", HALL), inPlace("lost", { ar: null, en: null })];
    const lanes = lanesOf([talk, lost], [timed(lost, 0, 60)]);
    expect(lanes.map(({ key }) => key)).toEqual(["main hall", ""]);
    expect(laneOf(lanes, lost)).toBe(1);
    expect(lanesOf([talk, lost], [timed(talk, 0, 60)])).toHaveLength(1);
    expect(lanesOf([], []).map(({ key }) => key)).toEqual([""]);
  });

  it("stands for its place with both its names, when the sessions name it in one language and a pin in both", () => {
    const talk = inPlace("talk", { ar: HALL.ar, en: null });
    const [lane] = lanesOf([talk], [timed(talk, 0, 60)]);
    const places = placesOf([TENT, HALL, { ar: HALL.ar, en: null }]);
    expect(placeOfLane(lane?.key ?? "", [talk], places)).toEqual(HALL);
    // A pin that calls it otherwise in the other language is still the same place.
    const renamed = { ar: HALL.ar, en: "Grand hall" };
    const both = inPlace("both", HALL);
    expect(placeOfLane("main hall", [both], placesOf([renamed, HALL]))).toEqual(renamed);
    expect(placeOfLane("main hall", [both], [])).toEqual(HALL);
  });

  it("stands for no place when it has none, or when its place is gone", () => {
    const lost = inPlace("lost", { ar: null, en: null });
    expect(placeOfLane("", [lost], [HALL])).toBeUndefined();
    expect(placeOfLane("main hall", [lost], [HALL])).toBeUndefined();
  });

  it("shows only the places a day uses once there are many", () => {
    const many = Array.from({ length: 9 }, (_, at) =>
      inPlace(`s${at}`, { ar: null, en: `Stage ${at}` }),
    );
    const today = many.slice(3, 5).map((session) => timed(session, 0, 60));
    expect(lanesOf(many, today).map(({ en }) => en)).toEqual(["Stage 3", "Stage 4"]);
  });
});

const one = (id: string, from: number, to: number) => timed(teamSession({ id }), from, to);

describe("at the same time", () => {
  it("finds what is in the same place at the same time, and lets one follow the other", () => {
    const talk = inPlace("talk", HALL);
    const same = { ...inPlace("same", { ar: null, en: "Main hall" }) };
    const after = { ...same, startsAt: talk.endsAt, endsAt: "2026-12-24T17:00:00.000Z" };
    expect(clashesOf(talk, [same]).map(({ id }) => id)).toEqual(["same"]);
    expect(clashesOf(talk, [after, inPlace("tent", TENT)])).toEqual([]);
    const nowhere = inPlace("nowhere", { ar: null, en: null });
    expect(clashesOf(nowhere, [{ ...nowhere, id: "other" }])).toEqual([]);
  });

  it("sets what overlaps side by side, and gives the next one the whole lane again", () => {
    const columns = columnsOf([
      one("a", 600, 700),
      one("b", 630, 660),
      one("c", 660, 720),
      one("d", 720, 780),
    ]);
    expect(columns.get("a")).toEqual({ column: 0, columns: 2 });
    expect(columns.get("b")).toEqual({ column: 1, columns: 2 });
    expect(columns.get("c")).toEqual({ column: 1, columns: 2 });
    expect(columns.get("d")).toEqual({ column: 0, columns: 1 });
  });

  it("sets what follows a very short one beside it, because that is drawn longer", () => {
    const columns = columnsOf([one("a", 600, 610), one("b", 610, 640)]);
    expect(columns.get("b")).toEqual({ column: 1, columns: 2 });
  });
});
