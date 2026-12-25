import { describe, expect, it } from "vitest";
import { shownProblems } from "#src/lib/shown-problems.ts";

const FOUND = { name: "studio.new.nameNeeded", endsAt: "events.invalid.endsAt" };

describe("what a form says is wrong", () => {
  it("is nothing before a field was left", () => {
    expect(shownProblems(FOUND, new Set())).toEqual({});
  });

  it("is a field that was left, and only while it is wrong", () => {
    expect(shownProblems(FOUND, new Set(["name", "timezone"]))).toEqual({
      name: "studio.new.nameNeeded",
    });
  });
});
