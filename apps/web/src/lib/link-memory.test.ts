import { describe, expect, it } from "vitest";
import { endingOf, heldFragment, holdFragment, keepEnding } from "#src/lib/link-memory.ts";

describe("a private link after its page was left", () => {
  it("is there again for the same page, however often", () => {
    holdFragment("/invite", "#token=a");
    expect(heldFragment("/invite")).toBe("#token=a");
    expect(heldFragment("/invite")).toBe("#token=a");
  });

  it("is given to no other page", () => {
    holdFragment("/invite", "#token=b");
    expect(heldFragment("/i")).toBe("");
    expect(heldFragment("/help")).toBe("");
  });

  it("makes room for the link opened after it", () => {
    holdFragment("/i", "#token=c");
    holdFragment("/i", "#token=d");
    expect(heldFragment("/i")).toBe("#token=d");
    holdFragment("/invite", "");
    expect(heldFragment("/i")).toBe("");
  });

  it("keeps how it ended, for that link alone and until it is told to forget", () => {
    keepEnding("a", "stopped");
    expect(endingOf("a")).toBe("stopped");
    expect(endingOf("b")).toBeUndefined();
    expect(endingOf(undefined)).toBeUndefined();
    keepEnding("a", undefined);
    expect(endingOf("a")).toBeUndefined();
  });
});
