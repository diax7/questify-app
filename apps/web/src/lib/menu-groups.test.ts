import { describe, expect, it } from "vitest";
import { isGroupOpen, readChoices, type GroupsNow } from "#src/lib/menu-groups.ts";

const now = (more: Partial<GroupsNow>): GroupsNow => ({
  choices: {},
  first: ["build"],
  current: null,
  shutHere: false,
  ...more,
});

describe("isGroupOpen", () => {
  it("opens what matters now, until the person has chosen", () => {
    expect([isGroupOpen("build", now({})), isGroupOpen("run", now({}))]).toEqual([true, false]);
    const chosen = now({ choices: { build: false, run: true } });
    expect([isGroupOpen("build", chosen), isGroupOpen("run", chosen)]).toEqual([false, true]);
  });

  it("keeps the open page's group open, also one closed on another page, until it is closed here", () => {
    const here = now({ current: "run", choices: { run: false } });
    expect(isGroupOpen("run", here)).toBe(true);
    expect(isGroupOpen("run", { ...here, shutHere: true })).toBe(false);
  });
});

describe("readChoices", () => {
  it("reads what was kept and leaves out what it does not know", () => {
    expect(readChoices('{"build":false,"run":true,"rewards":"yes"}')).toEqual({
      build: false,
      run: true,
    });
  });

  it("reads anything else as no choice", () => {
    expect([null, "", "nonsense", "null", "3"].map(readChoices)).toEqual([{}, {}, {}, {}, {}]);
  });
});
