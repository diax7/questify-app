import { describe, expect, it } from "vitest";
import { addressWith, turnedEntry } from "#src/ui/address.tsx";

describe("the address of what a page has open", () => {
  it("takes the changed values and leaves out what is gone", () => {
    const now = new URLSearchParams("show=done&edit=3");
    expect(addressWith("/en/list", now, { edit: "4" })).toBe("/en/list?show=done&edit=4");
    expect(addressWith("/en/list", now, { edit: null, show: "" })).toBe("/en/list");
  });

  it("still knows after a turn that its page opened it, so closing steps back", () => {
    expect(turnedEntry({ questifyDrawer: true })).toEqual({ questifyDrawer: true });
    expect(turnedEntry(null)).toBeNull();
  });

  it("never hands the router its own marks back: it would not follow the turn", () => {
    const marks = { __NA: true, __PRIVATE_NEXTJS_INTERNALS_TREE: {} };
    expect(turnedEntry({ ...marks, questifyDrawer: true })).toEqual({ questifyDrawer: true });
    expect(turnedEntry(marks)).toBeNull();
  });
});
