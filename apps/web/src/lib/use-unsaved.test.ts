import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { useUnsavedReports, withReport } from "#src/lib/use-unsaved.ts";

describe("withReport", () => {
  it("adds a source that reports unsaved edits and drops one that no longer does", () => {
    const one = withReport(new Set(), "details", true);
    expect([...one]).toEqual(["details"]);
    const two = withReport(one, "rules", true);
    expect([...two].toSorted()).toEqual(["details", "rules"]);
    expect([...withReport(two, "details", false)]).toEqual(["rules"]);
  });

  it("returns the same set when the report changes nothing, so nothing renders again", () => {
    const held = new Set(["details"]);
    expect(withReport(held, "details", true)).toBe(held);
    expect(withReport(held, "rules", false)).toBe(held);
  });

  it("does not change the set it was given", () => {
    const held = new Set(["details"]);
    withReport(held, "rules", true);
    withReport(held, "details", false);
    expect([...held]).toEqual(["details"]);
  });
});

/** What the hook gave the one drawing there is: nothing here is ever drawn a second time. */
function drawnOnce(): ReturnType<typeof useUnsavedReports> {
  const drawn: ReturnType<typeof useUnsavedReports>[] = [];
  function Page() {
    drawn.push(useUnsavedReports());
    return null;
  }
  renderToStaticMarkup(createElement(Page));
  const [reports] = drawn;
  if (reports === undefined) {
    throw new Error("the page was not drawn");
  }
  return reports;
}

describe("useUnsavedReports", () => {
  it("knows a report at once, before the page is drawn again: a form that was saved may close its drawer", () => {
    const { holds, report } = drawnOnce();
    expect(holds()).toBe(false);
    report("form", true);
    expect(holds()).toBe(true);
    report("form", false);
    expect(holds()).toBe(false);
  });

  it("holds until the last form has said that it holds nothing", () => {
    const { holds, report } = drawnOnce();
    report("details", true);
    report("rules", true);
    report("details", false);
    expect(holds()).toBe(true);
    report("rules", false);
    expect(holds()).toBe(false);
  });
});
