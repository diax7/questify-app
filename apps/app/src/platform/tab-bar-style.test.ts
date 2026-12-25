import { describe, expect, it } from "vitest";
import { dockDirection, dockRole, dockSelection, dockStyle } from "#src/platform/tab-bar-style.ts";

describe("the shared scanner bar", () => {
  it("reads from the right in Arabic", () => {
    expect(dockDirection(true)).toBe("rtl");
    expect(dockDirection(false)).toBe("ltr");
  });
  it("keeps the web safe area", () => {
    expect(dockStyle("web", 0)).toEqual({
      paddingBottom: "calc(4px + env(safe-area-inset-bottom, 0px))",
    });
  });
  it("honours the native home indicator with a small minimum on gesture-free phones", () => {
    expect(dockStyle("ios", 34)).toEqual({ paddingBottom: 34 });
    expect(dockStyle("android", 0)).toEqual({ paddingBottom: 4 });
    expect(dockStyle("android", 24)).toEqual({ paddingBottom: 24 });
  });
});

it("separates the current web destination from native tab selection", () => {
  expect(dockSelection("web", true)).toEqual({ "aria-current": "page" });
  expect(dockSelection("web", false)).toEqual({});
  expect(dockRole("web")).toEqual({ role: "navigation" });
  expect(dockRole("ios")).toEqual({ accessibilityRole: "tablist" });
  expect(dockSelection("ios", true)).toEqual({ accessibilityState: { selected: true } });
  expect(dockSelection("android", false)).toEqual({ accessibilityState: { selected: false } });
});
