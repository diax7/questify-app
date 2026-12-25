import { useEffect, useSyncExternalStore } from "react";
import { vi } from "vitest";

/**
 * A screen a test holds in its hands: whether it is the one being looked at, and whether the app is in front. Import
 * this file before the hooks under test, and run them with `runHook`.
 */
type AppStatus = "active" | "background";

const now: { looked: boolean; app: AppStatus } = { looked: true, app: "active" };
const lookers = new Set<() => void>();
const appWatchers = new Set<(status: AppStatus) => void>();

const look = (looked: boolean): void => {
  now.looked = looked;
  for (const looker of lookers) looker();
};
const move = (app: AppStatus): void => {
  now.app = app;
  for (const watcher of appWatchers) watcher(app);
};

export const screen = {
  /** Another screen covers this one, or it is the one being looked at again. */
  covered: () => look(false),
  shown: () => look(true),
  /** The person leaves the app, or comes back to it. */
  away: () => move("background"),
  back: () => move("active"),
} as const;

const watchLook = (listener: () => void) => {
  lookers.add(listener);
  return () => {
    lookers.delete(listener);
  };
};

/** As the router does it: the effect runs while the screen is looked at, and is cleaned up when it is covered. */
function useFocusEffect(effect: () => void | (() => void)): void {
  const looked = useSyncExternalStore(watchLook, () => now.looked);
  useEffect(() => (looked ? effect() : undefined), [effect, looked]);
}

const useIsFocused = (): boolean => useSyncExternalStore(watchLook, () => now.looked);

/** Where a hook sends the person, and what the page was opened with. */
export const router = {
  push: vi.fn<(to: unknown) => void>(),
  replace: vi.fn<(to: unknown) => void>(),
  dismissTo: vi.fn<(to: string) => void>(),
  back: vi.fn<() => void>(),
  canGoBack: vi.fn<() => boolean>(() => false),
  setParams: vi.fn<(to: Readonly<Record<string, string | undefined>>) => void>(),
};
export const opened: Record<string, string> = {};
/** The page in front: its address, and the folders of its route. */
export const place = { path: "/home", segments: ["event", "[eventId]", "(tabs)", "index"] };

vi.mock("expo-router", () => ({
  useFocusEffect,
  useIsFocused,
  router,
  useLocalSearchParams: () => opened,
  usePathname: () => place.path,
  useSegments: () => place.segments,
}));
vi.mock("react-native", () => ({
  // A hook may live beside a view: nothing is drawn.
  View: () => null,
  StyleSheet: { create: (styles: unknown) => styles },
  // Curves are named when a file is read; nothing moves here.
  Easing: { in: vi.fn(), out: vi.fn(), inOut: vi.fn(), back: vi.fn() },
  Image: { prefetch: vi.fn(() => Promise.resolve(true)) },
  Platform: { OS: "ios" },
  Linking: { openSettings: vi.fn(() => Promise.resolve()) },
  AppState: {
    get currentState() {
      return now.app;
    },
    addEventListener: (_kind: string, watcher: (status: AppStatus) => void) => {
      appWatchers.add(watcher);
      return { remove: () => appWatchers.delete(watcher) };
    },
  },
}));

/** Only the clocks a screen uses: React's own scheduling must go on. */
export const holdClock = () =>
  vi.useFakeTimers({
    toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"],
  });
