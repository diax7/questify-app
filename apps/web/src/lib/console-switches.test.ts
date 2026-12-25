import { FEATURES, TUNING, buildSwitchesView, REGISTRIES, type TuningRow } from "@questify/shared";
import { describe, expect, it } from "vitest";
import {
  NO_MESSAGE,
  featurePath,
  nameKeyOf,
  numberFor,
  readSwitches,
  takeMessage,
  tuningPath,
  wholeNumberOf,
} from "./console-switches.ts";

const NUMBER: TuningRow = {
  key: "readinessDays",
  value: 14,
  default: 14,
  min: 1,
  max: 60,
  changed: false,
  serverOnly: true,
};

describe("the switches page", () => {
  it("names every feature and number of the app, so no row shows a bare key", () => {
    for (const key of Object.keys(FEATURES)) {
      expect(nameKeyOf("feature", key), key).toBeDefined();
    }
    for (const key of Object.keys(TUNING)) {
      expect(nameKeyOf("number", key), key).toBeDefined();
    }
    expect(nameKeyOf("number", "readinessDays")).toBe("console.switches.number.readinessDays");
    expect(nameKeyOf("number", "guestListDays")).toBe("hq.number.guestListDays");
    expect(nameKeyOf("feature", "teleporter")).toBeUndefined();
    expect(nameKeyOf("feature", "constructor")).toBeUndefined();
  });

  it("reads the API's view and refuses another shape", () => {
    const view = buildSwitchesView(REGISTRIES, {});
    expect(readSwitches(view)).toEqual(view);
    expect(readSwitches({ features: [] })).toBeUndefined();
    expect(readSwitches(undefined)).toBeUndefined();
  });

  it("builds escaped API paths", () => {
    expect(featurePath("shop")).toBe("/v1/admin/switches/features/shop");
    expect(tuningPath("a/b")).toBe("/v1/admin/switches/tuning/a%2Fb");
  });
});

describe("the players' message", () => {
  const needed = "console.messages.issue.required";

  it("is what was typed, trimmed, or none where none is needed", () => {
    expect(takeMessage({ ar: " متوقف ", en: " Paused " }, true)).toEqual({
      ok: true,
      message: { ar: "متوقف", en: "Paused" },
    });
    expect(takeMessage({ ar: " ", en: "" }, false)).toEqual({ ok: true, message: null });
    expect(takeMessage(NO_MESSAGE, true)).toEqual({
      ok: false,
      faults: { ar: needed, en: needed },
    });
  });

  it("takes one language for the players of both", () => {
    expect(takeMessage({ ar: "متوقف", en: "" }, false)).toEqual({
      ok: true,
      message: { ar: "متوقف", en: "متوقف" },
    });
    expect(takeMessage({ ar: " ", en: "Paused" }, true)).toEqual({
      ok: true,
      message: { ar: "Paused", en: "Paused" },
    });
  });

  it("says when a paste brought hidden signs along", () => {
    expect(takeMessage({ ar: "متوقف", en: "Paused\u202e" }, false)).toEqual({
      ok: false,
      faults: { en: "hq.text.signs" },
    });
  });
});

describe("a tuning number", () => {
  it.each([
    ["12", 12],
    [" 7 ", 7],
    ["1.5", Number.NaN],
    ["", Number.NaN],
    ["1e3", Number.NaN],
    ["-3", Number.NaN],
    ["12345678901", Number.NaN],
  ])("reads %j as %s", (text, expected) => {
    expect(wholeNumberOf(text)).toBe(expected);
  });

  it("is usable only inside the row's range, both ends included", () => {
    expect(numberFor(NUMBER, "1")).toBe(1);
    expect(numberFor(NUMBER, "60")).toBe(60);
    expect(numberFor(NUMBER, "0")).toBeUndefined();
    expect(numberFor(NUMBER, "61")).toBeUndefined();
    expect(numberFor(NUMBER, "abc")).toBeUndefined();
  });
});
