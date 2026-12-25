import { describe, expect, it } from "vitest";
import { joined, type RowsPage } from "#src/lib/use-console-pages.ts";

const first: RowsPage<string, string> = { rows: ["a", "b"], next: "b" };

describe("joined", () => {
  it("has no rows before the first page is there", () => {
    expect(joined(null, null)).toEqual({ rows: [], next: null });
  });

  it("is the first page as long as nobody asked for more", () => {
    expect(joined(first, null)).toEqual(first);
  });

  it("goes on after the first page with what came since, and from there", () => {
    expect(joined(first, { of: first, rows: ["c"], next: null })).toEqual({
      rows: ["a", "b", "c"],
      next: null,
    });
  });

  it("forgets what came after an earlier first page once a new one is there", () => {
    const again: RowsPage<string, string> = { rows: ["z", "a"], next: "a" };
    expect(joined(again, { of: first, rows: ["c"], next: null })).toEqual(again);
  });
});
