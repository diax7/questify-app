import { beforeEach, expect, it, vi } from "vitest";
import { runHook } from "#src/testing/run-hook.ts";

const phone = vi.hoisted(() => ({ OS: "ios", screenReader: vi.fn(async () => true) }));
vi.mock("react-native", () => ({
  AccessibilityInfo: {
    addEventListener: () => undefined,
    isReduceMotionEnabled: async () => false,
    isScreenReaderEnabled: phone.screenReader,
  },
  Platform: phone,
}));

// A setting is asked once for the whole app, so every case starts the app anew.
beforeEach(() => {
  vi.resetModules();
  phone.screenReader.mockClear();
});

async function screenReaderOn(os: string) {
  phone.OS = os;
  const { useScreenReader } = await import("#src/motion/settings.ts");
  return (await runHook(useScreenReader)).now();
}

it("knows from the phone whether somebody listens", async () => {
  expect(await screenReaderOn("ios")).toBe(true);
  phone.screenReader.mockResolvedValueOnce(false);
  vi.resetModules();
  expect(await screenReaderOn("android")).toBe(false);
});

it("leaves it open in a browser, where React Native Web would say yes for everybody", async () => {
  expect(await screenReaderOn("web")).toBeUndefined();
  expect(phone.screenReader).not.toHaveBeenCalled();
});
