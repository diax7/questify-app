import { createElement as h, useEffect, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { holdClock, screen } from "#src/testing/screen.ts";
import { useCovered } from "#src/components/sheet-count.ts";
import { runHook, type Running } from "#src/testing/run-hook.ts";

type Part = Readonly<{ children?: ReactNode }>;
type Laid = Part & Readonly<{ onLayout?: (event: unknown) => void }>;

/** Whether the person turned motion off, and what the phone draws of the sheet now. */
const world = vi.hoisted(() => ({ still: false, seen: false }));

const Box = ({ children }: Part) => children;
const Moving = ({ onLayout, children }: Laid) => {
  useEffect(() => onLayout?.({ nativeEvent: { layout: { height: 600 } } }), [onLayout]);
  return children;
};
// In a browser and on an iPhone what it holds leaves the screen one step after it was hidden.
const Modal = ({ visible, children }: Part & Readonly<{ visible: boolean }>) => {
  const [holds, setHolds] = useState(visible);
  useEffect(() => setHolds(visible), [visible]);
  world.seen = visible;
  return visible || holds ? children : null;
};

// The library's own `Animated`, because it ends a motion as soon as nothing that moves is on the screen any more: what it
// gives a test instead has no motion at all. It takes the place of what `screen.ts` puts there, so it is named after that.
vi.doMock("react-native", async () => {
  const { default: Animated } = await vi.importActual<{ default: Record<string, any> }>(
    "react-native-web/dist/vendor/react-native/Animated/AnimatedImplementation.js",
  );
  return {
    Animated: { ...Animated, View: Animated["createAnimatedComponent"](Moving) },
    Easing: { in: () => Number, out: () => Number, inOut: () => Number, back: () => Number },
    KeyboardAvoidingView: Box,
    Modal,
    Platform: { OS: "web" },
    Pressable: Box,
    StyleSheet: { create: (styles: unknown) => styles, absoluteFill: {} },
    View: Box,
    useWindowDimensions: () => ({ width: 390, height: 844, fontScale: 1 }),
  };
});
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34 }),
}));
vi.mock("#src/motion/settings.ts", () => ({ useReduceMotion: () => world.still }));
vi.mock("#src/i18n/provider.tsx", () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock("#src/art/Art.tsx", () => ({ Art: () => null }));
vi.mock("#src/components/AppText.tsx", () => ({ AppText: () => null }));
vi.mock("#src/components/Controls.tsx", () => ({ Button: () => null }));
vi.mock("#src/components/PageBody.tsx", () => ({ PageBody: ({ children }: Part) => children }));
vi.mock("#src/components/Realm.tsx", () => ({ TextureLayer: () => null }));
vi.mock("#src/components/RoundButton.tsx", () => ({ RoundButton: () => null }));
vi.mock("#src/components/Tone.tsx", () => ({ OnTone: ({ children }: Part) => children }));

const { Sheet } = await import("#src/components/Sheet.tsx");

let visible: boolean;
let page: Running<boolean>;
/** Long enough for any motion of a sheet to end. */
const rests = () => page.does(() => vi.advanceTimersByTime(2000));
const turns = async (to: boolean) => {
  visible = to;
  await page.draws();
};

beforeEach(() => {
  holdClock();
  Object.assign(globalThis, {
    requestAnimationFrame: (next: () => void) => setTimeout(next, 16),
    cancelAnimationFrame: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
  });
  screen.shown();
});
afterEach(async () => {
  await page.leaves();
  vi.useRealTimers();
});

describe.each([
  ["with motion", false],
  ["with Reduce Motion", true],
])("a sheet whose screen lies under another one, %s", (_name, still) => {
  // It stands open on its page, and rests.
  beforeEach(async () => {
    world.still = still;
    visible = true;
    page = await runHook(useCovered, () =>
      h(Sheet, { visible, title: "Quest", onClose: () => undefined }),
    );
    await rests();
    expect([world.seen, page.now()]).toEqual([true, true]);
  });

  it("is out of sight there, and stands as before when the screen comes back", async () => {
    await page.does(screen.covered);
    expect([world.seen, page.now()]).toEqual([false, false]);
    await rests();
    await page.does(screen.shown);
    expect([world.seen, page.now()]).toEqual([true, true]);
    await rests();
    expect([world.seen, page.now()]).toEqual([true, true]);
  });

  it("never comes back once it was closed there", async () => {
    await page.does(screen.covered);
    await rests();
    await turns(false);
    await page.does(screen.shown);
    expect([world.seen, page.now()]).toEqual([false, false]);
    await rests();
    expect([world.seen, page.now()]).toEqual([false, false]);
  });

  it("is gone when its screen is covered while it falls", async () => {
    await turns(false);
    expect([world.seen, page.now()]).toEqual([!still, false]);
    await page.does(screen.covered);
    await page.does(screen.shown);
    expect(world.seen).toBe(false);
  });

  it("rises and falls again after all that", async () => {
    await page.does(screen.covered);
    await turns(false);
    await page.does(screen.shown);
    await turns(true);
    await rests();
    expect([world.seen, page.now()]).toEqual([true, true]);
    await turns(false);
    await rests();
    expect([world.seen, page.now()]).toEqual([false, false]);
  });
});
