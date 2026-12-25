import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { fillLegalPlaces, openLegalPlaces } from "#src/legal/places";

describe("fillLegalPlaces", () => {
  it("puts a value in every place of that name, with or without spaces inside", () => {
    expect(
      fillLegalPlaces("a {{PAGE}} b {{ PAGE }} c {{\tPAGE}}", { PAGE: "https://x.test/ar" }),
    ).toBe("a https://x.test/ar b https://x.test/ar c https://x.test/ar");
  });

  it("leaves a place without a value, a broken place and a name every object has", () => {
    const text = "{{OTHER}} {{PAGE} {{constructor}} {PAGE}";
    expect(fillLegalPlaces(text, { PAGE: "x" })).toBe(text);
  });

  it("writes a value as it is, also one with a dollar sign", () => {
    expect(fillLegalPlaces("{{PAGE}}", { PAGE: "$& $1 $$" })).toBe("$& $1 $$");
  });
});

describe("openLegalPlaces", () => {
  it("finds none in a finished text, also one with single braces", () => {
    expect(openLegalPlaces("نص كامل {واحد} } }} {")).toEqual([]);
  });

  it("names each open place once, sorted", () => {
    expect(openLegalPlaces("{{CR_NUMBER}} {{ADDRESS}} {{ CR_NUMBER }}")).toEqual([
      "ADDRESS",
      "CR_NUMBER",
    ]);
  });

  it("gives a broken place as it stands, to the end of its line, and still finds the next one", () => {
    expect(openLegalPlaces("No. {{CR_NUMBER}\nnext")).toEqual(["{{CR_NUMBER}"]);
    expect(openLegalPlaces("{{ }} {{CR_NUMBER}}")).toEqual(["CR_NUMBER", "{{ }} {{CR_NUMBER}}"]);
    expect(openLegalPlaces("the end {{")).toEqual(["{{"]);
    expect(openLegalPlaces("{{رقم السجل}}")).toEqual(["{{رقم السجل}}"]);
    expect(openLegalPlaces("{{{CR_NUMBER}}}")).toEqual(["{{{CR_NUMBER}}}"]);
  });

  it("finds the open values of the drafts, and one fewer once the deletion page is filled", () => {
    const folder = join(import.meta.dirname, "../../../../docs/legal");
    const drafts = readdirSync(folder)
      .filter((file) => file.endsWith(".md") && file !== "README.md")
      .map((file) => readFileSync(join(folder, file), "utf8"))
      .join("\n");
    const open = openLegalPlaces(drafts);
    expect(open).toContain("DELETION_PAGE_URL");
    const filled = fillLegalPlaces(drafts, { DELETION_PAGE_URL: "https://x.test" });
    expect(openLegalPlaces(filled)).toEqual(open.filter((place) => place !== "DELETION_PAGE_URL"));
  });

  it("reads a text made to be slow in one pass", () => {
    // The processor's own time, which a busy machine does not stretch.
    const started = process.cpuUsage();
    expect(openLegalPlaces("{{".repeat(50_000)).length).toBeLessThan(40);
    expect(openLegalPlaces(`{{${" ".repeat(100_000)}`)).toEqual(["{{"]);
    const { user, system } = process.cpuUsage(started);
    expect((user + system) / 1000).toBeLessThan(1000);
  });
});
