import { DEFAULT_TERMS } from "@questify/shared";
import { createElement as h } from "react";
import { describe, expect, it, vi } from "vitest";
import { draw, type Look } from "#src/testing/draw.ts";
import type { Refusal } from "#src/event/use-refusal.ts";

vi.mock("expo-router", () => ({ useIsFocused: () => true }));
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));
vi.mock("#src/platform/sound.ts", () => ({ sounds: { cue: () => undefined } }));
vi.mock("#src/platform/haptics.ts", () => ({ impactAsync: vi.fn(), notificationAsync: vi.fn() }));
vi.mock("#src/event/EventContext.tsx", () => ({ useTerms: () => DEFAULT_TERMS }));

const { SendButton } = await import("#src/event/SendButton.tsx");

const nothing = () => undefined;
const drawn = (refusal: Partial<Refusal> = {}, look?: Look) =>
  draw(
    h(SendButton, {
      refusal: { refused: null, wait: null, ...refusal },
      label: "Check code",
      onPress: nothing,
    }),
    look,
  );

describe("the button that sends an answer", () => {
  it("stands alone at first, and under the reason once an answer was refused", () => {
    expect(drawn()).toContain("Check code");
    expect(drawn()).not.toContain('role="alert"');
    const refused = drawn({ refused: { kind: "wrong_code", problem: null } });
    expect(refused.indexOf('role="alert"')).toBeGreaterThan(-1);
    expect(refused.indexOf("Check code")).toBeGreaterThan(refused.indexOf('role="alert"'));
  });

  it("makes room for the time to wait, and only for that", () => {
    const english = drawn({ wait: "4 minutes" });
    expect(english).toContain("Try again in 4 minutes");
    expect(english).not.toContain("Check code");
    expect(drawn({ wait: "4 دقائق" }, { language: "ar" })).toContain("أعد المحاولة بعد 4 دقائق");
  });
});
