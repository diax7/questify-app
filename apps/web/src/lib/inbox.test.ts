import { describe, expect, it } from "vitest";
import { previewOf, quoted } from "#src/lib/inbox.ts";
import { filtersFromQuery } from "#src/lib/tickets.ts";

describe("the Inbox page (T-616)", () => {
  it("opens the Help desk on Open, all kinds, for anything it does not know", () => {
    expect(filtersFromQuery({})).toEqual({ tab: "open", kind: null });
    expect(filtersFromQuery({ status: "deleted", kind: "app_" })).toEqual({
      tab: "open",
      kind: null,
    });
    expect(filtersFromQuery({ status: "closed", kind: "suggestion" })).toEqual({
      tab: "closed",
      kind: null,
    });
    expect(filtersFromQuery({ status: "closed", kind: "report_player" })).toEqual({
      tab: "closed",
      kind: "report_player",
    });
  });

  it("cuts a request to one line at a space, and says it was cut", () => {
    expect(previewOf("  Where   is\nmy prize? ")).toBe("Where is my prize?");
    expect(previewOf("")).toBe("");
    const long = `${"word ".repeat(30)}end`;
    const cut = previewOf(long);
    expect(cut.endsWith("…")).toBe(true);
    expect(cut.length).toBeLessThanOrEqual(81);
    expect(cut).not.toMatch(/\wwo…$/u);
    expect(previewOf("x".repeat(200))).toBe(`${"x".repeat(80)}…`);
    expect(previewOf("x".repeat(80))).toBe("x".repeat(80));
  });

  it("puts somebody's words in the marks of the page's language, and no marks around nothing", () => {
    expect(quoted("Where is it?", "en")).toBe("“Where is it?”");
    expect(quoted("أين هي؟", "ar")).toBe("«أين هي؟»");
    expect(quoted("", "ar")).toBe("");
  });
});
