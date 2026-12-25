import { draw } from "#src/testing/draw.ts";
import { runHook } from "#src/testing/run-hook.ts";
import { createElement as h, useContext, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("expo-router", () => ({ useIsFocused: () => true }));
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));
vi.mock("#src/platform/sound.ts", () => ({ sounds: { cue: () => undefined } }));
vi.mock("#src/platform/haptics.ts", () => ({ impactAsync: vi.fn(), notificationAsync: vi.fn() }));

const {
  SheetContext,
  momentStarted,
  sheetFalls,
  sheetOpened,
  useCalm,
  useCovered,
  useNothingOver,
} = await import("#src/components/sheet-count.ts");
const { Sheet } = await import("#src/components/Sheet.tsx");

/** Such as the seal of a quest, a camera or a game. */
const Undisturbed = () => {
  useNothingOver();
  return null;
};
/** What a page knows of what lies over it. */
const under = (over: ReactNode = null) =>
  runHook(
    () => ({ covered: useCovered(), calm: useCalm() }),
    () => over,
  );

describe("what lies over a page", () => {
  it("covers it until it begins to fall, and news waits until it has gone", async () => {
    const page = await under();
    expect(page.now()).toEqual({ covered: false, calm: true });
    const gone = sheetOpened();
    await page.draws();
    expect(page.now()).toEqual({ covered: true, calm: false });
    const landed = sheetFalls();
    await page.draws();
    expect(page.now()).toEqual({ covered: false, calm: false });
    await page.does(() => [landed(), gone()]);
    expect(page.now()).toEqual({ covered: false, calm: true });
    await page.leaves();
  });

  it("is counted once with all that lies in it, so a seal lets go of the trail as it falls", async () => {
    const gone = sheetOpened();
    const page = await under(h(SheetContext.Provider, { value: true, children: h(Undisturbed) }));
    expect(page.now().covered).toBe(true);
    const landed = sheetFalls();
    await page.draws();
    expect(page.now()).toEqual({ covered: false, calm: false });
    await page.does(() => [landed(), gone()]);
    await page.leaves();
  });

  it("is also a page of its own that nothing may disturb", async () => {
    const page = await under(h(Undisturbed));
    expect(page.now()).toEqual({ covered: true, calm: false });
    await page.leaves();
  });

  it("covers nothing while a moment plays on the page itself, which only keeps the news away", async () => {
    const page = await under();
    const over = momentStarted();
    await page.draws();
    expect(page.now()).toEqual({ covered: false, calm: false });
    await page.does(over);
    await page.leaves();
  });
});

/** Says where it lies. */
const Asks = () => h("b", null, useContext(SheetContext) ? "in a sheet" : "on a page");

describe("a sheet", () => {
  it("says to all it holds that it counts for it", () => {
    expect(draw(h(Asks))).toContain("on a page");
    const more = { visible: true, title: "Seal", onClose: () => undefined, children: h(Asks) };
    for (const bare of [true, false])
      expect(draw(h(Sheet, { ...more, bare }))).toContain("in a sheet");
  });
});
