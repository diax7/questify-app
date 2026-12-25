import { draw } from "#src/testing/draw.ts";
import { DEFAULT_TERMS } from "@questify/shared";
import { createElement as h } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const HERE = vi.hoisted(() => ({
  push: vi.fn<(to: string) => void>(),
  shop: true,
  balance: 140 as number | null,
  /** What the purse in the bar was given. */
  purses: [] as Readonly<{ balance: number; onPress?: () => void }>[],
}));
vi.mock("expo-router", () => ({ router: { push: HERE.push }, useIsFocused: () => true }));
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));
vi.mock("#src/api/app-session.ts", () => ({ api: {}, keyValueStore: {} }));
vi.mock("#src/platform/sound.ts", () => ({ sounds: { cue: () => undefined } }));
vi.mock("#src/platform/haptics.ts", () => ({}));
vi.mock("#src/auth/player.tsx", () => ({ usePlayer: () => ({ state: { status: "out" } }) }));
vi.mock("#src/push/unread-store.ts", () => ({ useUnread: () => 0 }));
vi.mock("#src/event/purse.ts", () => ({ useBalance: () => HERE.balance }));
vi.mock("#src/event/PurseChip.tsx", () => ({
  chip: {},
  PurseChip: (given: Readonly<{ balance: number; onPress?: () => void }>) => {
    HERE.purses.push(given);
    return null;
  },
}));
vi.mock("#src/event/EventContext.tsx", () => ({
  useEvent: () => ({
    eventId: "fair",
    events: [],
    knownName: "The fair",
    images: { logo: null },
    layout: { bar: ["home", "quests", "map", "rewards"] },
    featureOn: (feature: string) => feature !== "shop" || HERE.shop,
  }),
  useTerms: () => DEFAULT_TERMS,
}));

const { EventBar } = await import("#src/event/EventBar.tsx");

beforeEach(() => {
  HERE.push.mockClear();
  Object.assign(HERE, { shop: true, balance: 140, purses: [] });
});

describe("the purse in the bar of an event", () => {
  it("leads to the history of its points, from every tab", () => {
    draw(h(EventBar));
    expect(HERE.purses).toHaveLength(1);
    const [purse] = HERE.purses;
    expect(purse?.balance).toBe(140);
    purse?.onPress?.();
    expect(HERE.push.mock.calls).toEqual([["/event/fair/history"]]);
  });

  it("is not there without a shop, or before anybody knows what is in it", () => {
    HERE.shop = false;
    draw(h(EventBar));
    Object.assign(HERE, { shop: true, balance: null });
    draw(h(EventBar));
    expect(HERE.purses).toEqual([]);
  });
});
