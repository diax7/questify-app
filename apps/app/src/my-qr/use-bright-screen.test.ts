import { beforeEach, expect, it, vi } from "vitest";
import { runHook } from "#src/testing/run-hook.ts";

const page = vi.hoisted(() => ({
  looked: true,
  here: true,
  told: undefined as ((here: boolean) => void) | undefined,
  did: [] as string[],
}));
vi.mock("expo-router", () => ({ useIsFocused: () => page.looked }));
vi.mock("#src/platform/brightness.ts", () => ({
  brighten: () => page.did.push("bright"),
  restore: () => page.did.push("back"),
}));
vi.mock("#src/platform/front.ts", () => ({
  front: {
    here: () => page.here,
    onChange: (listener: (here: boolean) => void) => {
      page.told = listener;
      return () => (page.told = undefined);
    },
  },
}));

const { useBrightScreen } = await import("#src/my-qr/use-bright-screen.ts");

beforeEach(() => {
  Object.assign(page, { looked: true, here: true, told: undefined, did: [] });
});

it("is bright while the page is held up, and as before when it is left", async () => {
  const shown = await runHook(useBrightScreen);
  expect(page.did).toEqual(["bright"]);
  await shown.draws();
  expect(page.did).toEqual(["bright"]);
  await shown.leaves();
  expect(page.did).toEqual(["bright", "back"]);
  expect(page.told).toBeUndefined();
});

it("goes back with the app, and with a page that opens over this one", async () => {
  const shown = await runHook(useBrightScreen);
  page.told?.(false);
  page.told?.(true);
  expect(page.did).toEqual(["bright", "back", "bright"]);
  page.looked = false;
  await shown.draws();
  expect(page.did).toEqual(["bright", "back", "bright", "back"]);
  await shown.leaves();
  expect(page.did).toHaveLength(4);
});

it("does nothing for a page that a push opens behind a closed screen, until the app is there", async () => {
  page.here = false;
  await runHook(useBrightScreen);
  expect(page.did).toEqual([]);
  page.told?.(true);
  expect(page.did).toEqual(["bright"]);
});
