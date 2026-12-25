import { describe, expect, it } from "vitest";
import { leavesEdits } from "./use-leave-guard.ts";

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
