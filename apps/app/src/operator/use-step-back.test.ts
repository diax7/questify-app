import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "#src/testing/screen.ts";
import { runHook } from "#src/testing/run-hook.ts";

/** Android's Back, for whoever listens to it. */
const phone = vi.hoisted(() => ({ press: (): boolean => false }));
vi.mock("#src/platform/use-android-back.ts", () => ({
  useAndroidBack: (onBack: () => boolean) => {
    phone.press = onBack;
  },
}));

const { useStepBack } = await import("#src/operator/use-step-back.ts");

beforeEach(() => screen.shown());

describe("Android's Back inside a page", () => {
  it("does the page's own step, always the one of now, and is taken by it", async () => {
    const steps: string[] = [];
    const page = { step: "first" };
    const hook = await runHook(() => {
      const { step } = page;
      useStepBack(() => steps.push(step));
    });
    expect(phone.press()).toBe(true);
    page.step = "second";
    await hook.draws();
    expect(phone.press()).toBe(true);
    expect(steps).toEqual(["first", "second"]);
    await hook.leaves();
  });

  it("is left to the page that lies over this one", async () => {
    const step = vi.fn<() => void>();
    const hook = await runHook(() => useStepBack(step));
    await hook.does(() => screen.covered());
    expect(phone.press()).toBe(false);
    expect(step).not.toHaveBeenCalled();
    await hook.leaves();
  });
});
