import { draw } from "#src/testing/draw.ts";
import { createElement as h } from "react";
import { Dimensions } from "react-native";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("expo-router", () => ({ router: {}, useIsFocused: () => true }));
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));
vi.mock("#src/operator/PracticeStrip.tsx", () => ({ PracticeStrip: () => null }));
vi.mock("#src/platform/sound.ts", () => ({ sounds: { cue: () => undefined } }));

const { Arrival } = await import("#src/components/Arrival.tsx");
const { sceneRoom, titleFrom } = await import("#src/components/arrival-room.ts");

const window = (width: number, height: number) =>
  Dimensions.set({ window: { width, height, scale: 1, fontScale: 1 } } as never);
beforeEach(() => window(390, 844));

const step = (folded: boolean, room = sceneRoom({ width: 390, height: 844 }, 47, "steps")) =>
  h(Arrival, {
    title: "Phone",
    back: true,
    end: "PURSE",
    scene: { room, picture: "GATE", folded, steps: { at: 2, of: 3 } },
    footer: "ANSWER",
    children: "FIELDS",
  });
const inOrder = (html: string, words: readonly string[]) => {
  const places = words.map((word) => html.indexOf(word));
  expect(places, words.join(", ")).not.toContain(-1);
  expect(places).toEqual(places.toSorted((a, b) => a - b));
};

describe("a step on the way in", () => {
  it("begins with its picture, then says what it is, and keeps its answer in reach", () => {
    inOrder(draw(step(false)), ["GATE", "Phone", "FIELDS", "ANSWER"]);
    expect(draw(step(false))).toMatch(/<h1[^>]*>Phone/u);
  });

  it("names Back and says how far the way is, in both languages", () => {
    expect(draw(step(false))).toMatch(/aria-label="2 of 3" role="progressbar"/u);
    expect(draw(step(false))).toContain('aria-label="Back"');
    expect(draw(step(false), { language: "ar" })).toMatch(/aria-label="2 من 3"/u);
    expect(draw(step(false), { language: "ar" })).toContain('aria-label="رجوع"');
  });

  it("lets the picture go while a person types, and nothing else: the lanterns stay", () => {
    const typing = draw(step(true));
    expect(typing).not.toContain("GATE");
    expect(typing).toContain('aria-label="2 of 3"');
    inOrder(typing, ["Phone", "FIELDS", "ANSWER", "PURSE"]);
  });

  it("puts the picture beside the page in a wide window", () => {
    window(1280, 800);
    const room = sceneRoom({ width: 1280, height: 800 }, 47, "steps");
    expect(room.wide).toBe(true);
    const wide = draw(step(false, room));
    expect(wide).toContain(`width:${room.width}px`);
    inOrder(wide, ["GATE", 'aria-label="Back"', "Phone", "ANSWER"]);
  });

  it("keeps the title in one place there, whatever comes under it, and high up in a low window", () => {
    const from = (height: number) => titleFrom(sceneRoom({ width: 1280, height }, 0, "steps"));
    expect([560, 620, 800, 1200].map(from)).toEqual([0, 0, 90, 160]);
    window(1280, 800);
    const wide = draw(step(false, sceneRoom({ width: 1280, height: 800 }, 47, "steps")));
    expect(wide).toContain("padding-top:90px");
  });
});
