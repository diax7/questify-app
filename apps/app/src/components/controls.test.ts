import { createElement as h } from "react";
import { describe, expect, it, vi } from "vitest";
import { draw } from "#src/testing/draw.ts";

vi.mock("#src/platform/sound.ts", () => ({ sounds: { cue: () => undefined } }));

const { AppText } = await import("#src/components/AppText.tsx");
const { Button } = await import("#src/components/Controls.tsx");

const wordsOf = (html: string) =>
  html
    .replaceAll(/<[^>]+>/gu, " ")
    .replaceAll(/\s+/gu, " ")
    .trim();

describe("a button with something after its words", () => {
  it("draws it in the style of the words, and is called what can be read on it", () => {
    const drawn = draw(
      h(Button, {
        label: "Reserve",
        after: (words) =>
          h(AppText, { variant: "label", accessibilityLabel: "90 coins", style: words }, "90"),
        onPress: () => undefined,
      }),
    );
    expect(wordsOf(drawn)).toBe("Reserve 90");
    expect([...drawn.matchAll(/aria-label="([^"]*)"/gu)].map(([, label]) => label)).toEqual([
      "90 coins",
    ]);
    const looks = [...drawn.matchAll(/<div[^>]*style="([^"]*)"[^>]*>(?:Reserve|90)<\/div>/gu)];
    expect(looks).toHaveLength(2);
    expect(looks[0]?.[1]).toBe(looks[1]?.[1]);
  });
});
