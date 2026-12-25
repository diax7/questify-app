import { draw } from "#src/testing/draw.ts";
import { createElement as h } from "react";
import { expect, it, vi } from "vitest";
import type { Me } from "#src/auth/player.tsx";
import type { Fitting } from "#src/screens/use-locker.ts";

vi.mock("expo-router", () => ({ router: {}, useIsFocused: () => true }));
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));
vi.mock("#src/api/app-session.ts", () => ({ api: {}, keyValueStore: {} }));
vi.mock("#src/platform/sound.ts", () => ({ sounds: { cue: () => undefined } }));
vi.mock("#src/platform/haptics.ts", () => ({}));

const { LookBar } = await import("#src/screens/LookBar.tsx");

const bar = (over: Partial<Fitting>) => {
  const fitting = { held: null, changed: true, busy: false, problem: null, ...over } as Fitting;
  const html = draw(h(LookBar, { fitting, me: {} as Me }));
  return html.split("<button").slice(1);
};
/** Whether the button with these words can be pressed. */
const canPress = (buttons: readonly string[], words: string) =>
  buttons.some((one) => one.includes(words) && !/^[^>]*(?:aria-)?disabled/u.test(one));

it("takes nothing back while nobody knows what others see, and nothing at all while it saves", () => {
  const open = bar({ unsure: false });
  expect(canPress(open, "Undo")).toBe(true);
  expect(canPress(open, "Save look")).toBe(true);
  const unsure = bar({ unsure: true });
  expect(canPress(unsure, "Undo")).toBe(false);
  expect(canPress(unsure, "Save look")).toBe(true);
  const busy = bar({ busy: true });
  expect(canPress(busy, "Undo")).toBe(false);
  expect(canPress(busy, "Save look")).toBe(false);
});
