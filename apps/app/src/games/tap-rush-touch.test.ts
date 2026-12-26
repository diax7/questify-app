import { LEVELS } from "@questify/shared";
import { createElement as h, type ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { runHook } from "#src/testing/run-hook.ts";

/** What the game gives each cell it draws. */
type Cell = Readonly<{
  onPressIn: () => void;
  onPress?: () => void;
  delayPressIn?: number | undefined;
}>;

const board = vi.hoisted(() => ({
  cells: [] as Cell[],
  inside: (at: { children?: ReactNode }) => at.children ?? null,
}));

vi.mock("#src/motion/timing.ts", () => ({ beat: { press: 80 }, nativeDriver: true }));
vi.mock("react-native", () => ({
  View: board.inside,
  Animated: {
    View: board.inside,
    Value: class {
      setValue = vi.fn();
    },
  },
  Pressable: (cell: Cell) => {
    board.cells.push(cell);
    return null;
  },
  StyleSheet: { create: (styles: unknown) => styles },
}));
vi.mock("#src/art/Art.tsx", () => ({ Art: () => null }));
vi.mock("#src/games/GameStatus.tsx", () => ({ GameStatus: () => null }));
vi.mock("#src/games/RealtimeRound.tsx", async () => {
  const { startPause } =
    await vi.importActual<typeof import("#src/games/realtime.ts")>("#src/games/realtime.ts");
  const running = startPause(0);
  return {
    PauseCover: () => null,
    usePausableRound: () => ({ read: () => running, cover: { kind: "none" } }),
  };
});
vi.mock("#src/i18n/Directed.tsx", () => ({ Directed: board.inside }));
vi.mock("#src/i18n/provider.tsx", () => ({
  useI18n: () => ({ t: (key: string) => key, language: "en" }),
}));
vi.mock("#src/motion/settings.ts", () => ({ useReduceMotion: () => true }));
vi.mock("#src/platform/haptics.ts", () => ({
  ImpactFeedbackStyle: { Light: "light" },
  impactAsync: () => Promise.resolve(),
}));

const { TapRushGame } = await import("#src/games/TapRushGame.tsx");

type Touch = Readonly<{ persist: () => void; nativeEvent: Readonly<{ type: string }> }>;
type Responder = Readonly<{
  getEventHandlers: () => Readonly<
    Record<"onResponderGrant" | "onResponderRelease", (touch: Touch) => void>
  >;
}>;
/** The browser's own part of a `Pressable`, as react-native-web brings it. */
const { default: PressResponder } = await vi.importActual<
  Readonly<{ default: new (config: object) => Responder }>
>("react-native-web/dist/cjs/modules/usePressEvents/PressResponder");

/** A finger that is off the cell again before 50 ms are over. */
function tapQuickly({ delayPressIn, onPress, onPressIn }: Cell) {
  const config = { delayPressStart: delayPressIn, onPress, onPressStart: onPressIn };
  const { onResponderGrant, onResponderRelease } = new PressResponder(config).getEventHandlers();
  const touch: Touch = { persist: () => undefined, nativeEvent: { type: "touchstart" } };
  onResponderGrant(touch);
  onResponderRelease(touch);
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("counts a quick tap in a browser too", async () => {
  let now = 0;
  const frames: (() => void)[] = [];
  vi.stubGlobal("requestAnimationFrame", (frame: () => void) => frames.push(frame));
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  vi.spyOn(performance, "now").mockImplementation(() => now);
  const params = LEVELS.tap_rush.easy;
  const onFinish = vi.fn();
  const round = { seed: 1, params, room: { width: 360, height: 480 }, deadlineAt: "", offsetMs: 0 };
  const game = await runHook(
    () => undefined,
    () => h(TapRushGame, { ...round, onFinish }),
  );

  const cell = board.cells[5]!;
  now = 400;
  tapQuickly(cell);
  // As a browser does it by itself: nobody hears of this one.
  now = 900;
  tapQuickly({ ...cell, delayPressIn: undefined });
  now = params.timeLimitSeconds * 1000;
  await game.does(() => frames.at(-1)?.());

  expect(onFinish).toHaveBeenCalledWith(expect.objectContaining({ inputs: [{ t: 400, cell: 5 }] }));
  await game.leaves();
});
