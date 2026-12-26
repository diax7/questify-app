import { draw } from "#src/testing/draw.ts";
import { createElement as h } from "react";
import { describe, expect, it, vi } from "vitest";
import type { PlayerEntry } from "#src/auth/use-sign-in.ts";

vi.mock("expo-router", () => ({ router: {}, useIsFocused: () => true }));
vi.mock("react-native-safe-area-context", async () => ({
  SafeAreaView: (await import("react-native")).View,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
vi.mock("#src/platform/sound.ts", () => ({ sounds: { cue: () => undefined } }));
vi.mock("#src/platform/haptics.ts", () => ({ impactAsync: vi.fn(), notificationAsync: vi.fn() }));

const { PlayerStep } = await import("#src/auth/PlayerStep.tsx");

const nothing = () => undefined;
const ENTRY: PlayerEntry = {
  avatar: "fox",
  choose: nothing,
  name: "Fox_1234",
  type: nothing,
  another: nothing,
  year: "2020",
  typeYear: nothing,
  complete: true,
  busy: false,
  create: nothing,
};
const PROFILE = { step: "profile", channel: "email", signupToken: "s" } as const;

/** Where the words stand on the page: the two fields and what came of the last try. */
const order = (said: string, aboutName?: boolean): string[] => {
  const problem = { ar: said, en: said };
  const html = draw(h(PlayerStep, { entry: ENTRY, state: { ...PROFILE, problem, aboutName } }));
  return [">Username<", ">Year of birth<", said].toSorted((a, b) => {
    expect(html).toContain(a);
    return html.indexOf(a) - html.indexOf(b);
  });
};

describe("what is wrong with a new player's profile", () => {
  it("stands under the name when it is about the name", () => {
    expect(order("Taken.", true)).toEqual([">Username<", "Taken.", ">Year of birth<"]);
  });

  it("stands under the year of birth when it is about the year, or about neither", () => {
    expect(order("Too young.")).toEqual([">Username<", ">Year of birth<", "Too young."]);
  });
});
