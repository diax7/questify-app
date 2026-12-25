import { describe, expect, it } from "vitest";
import { leavesDrawer, leavesEdits } from "./use-leave-guard.ts";

describe("leavesEdits", () => {
  const design = ["/en/e/1/design", "/en/e/1/layout"];

  it("holds back every other page, and nothing on the page itself", () => {
    expect(leavesEdits("/en/e/1/quests", "/en/e/1/rewards", [])).toBe(true);
    expect(leavesEdits("/en/e/1/quests", "/en/e/1/quests", [])).toBe(false);
  });

  it("lets a draft go along to the pages it lives on, and to no other", () => {
    expect(leavesEdits("/en/e/1/design", "/en/e/1/layout", design)).toBe(false);
    expect(leavesEdits("/en/e/1/design", "/en/e/1/quests", design)).toBe(true);
    expect(leavesEdits("/en/e/1/design", "/en/e/2/layout", design)).toBe(true);
    expect(leavesEdits("/en/e/1/quests", "/en/e/1/layout", design)).toBe(true);
  });
});

const at = (address: string): URL => new URL(address, "https://questify.example");

describe("leavesDrawer", () => {
  const session = at("/en/e/1/sessions?edit=a");

  it("holds back a link to another drawer of the same page, and to any other page", () => {
    expect(leavesDrawer(session, at("/en/e/1/sessions?new=1&like=a"))).toBe(true);
    expect(leavesDrawer(session, at("/en/e/1/sessions?edit=b"))).toBe(true);
    expect(leavesDrawer(session, at("/en/e/1/sessions"))).toBe(true);
    expect(leavesDrawer(session, at("/en/e/1/quests?edit=a"))).toBe(true);
  });

  it("lets a link through that stays in the drawer", () => {
    expect(leavesDrawer(session, at("/en/e/1/sessions?edit=a#place"))).toBe(false);
  });
});
