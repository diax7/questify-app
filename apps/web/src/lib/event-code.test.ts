import { describe, expect, it } from "vitest";
import { eventPathOf } from "#src/lib/event-code.ts";

describe("where a typed code leads", () => {
  it.each([
    ["LANTERN", "/en/e/LANTERN"],
    ["  lantern ", "/en/e/LANTERN"],
    ["lan tern", "/en/e/LANTERN"],
    ["crew٢٦", "/en/e/CREW26"],
    ["https://questify.nafes.com/ar/e/LANTERN", "/en/e/LANTERN"],
    // A wrong one leads to the page that says so, with the code in its field.
    ["no-such", "/en/e/NO-SUCH"],
    ["a/b?c", "/en/e/A%2FB%3FC"],
  ])("%j opens %s", (typed, path) => {
    expect(eventPathOf(typed, "en")).toBe(path);
  });

  it("keeps the language of the page the code was typed on", () => {
    expect(eventPathOf("LANTERN", "ar")).toBe("/ar/e/LANTERN");
  });

  it.each(["", "   ", "\t"])("leads nowhere when nothing was typed (%j)", (typed) => {
    expect(eventPathOf(typed, "en")).toBeNull();
  });

  it("takes the start of a very long text only", () => {
    expect(eventPathOf("x".repeat(500), "en")).toBe(`/en/e/${"X".repeat(64)}`);
  });
});
