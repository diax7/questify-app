import { createElement as h } from "react";
import { describe, expect, it, vi } from "vitest";
import { draw, stylesIn } from "#src/testing/draw.ts";

vi.mock("#src/platform/sound.ts", () => ({ sounds: { cue: () => undefined } }));

const { AppText } = await import("#src/components/AppText.tsx");
const { Button } = await import("#src/components/Controls.tsx");

const wordsOf = (html: string) =>
  html
    .replaceAll(/<[^>]+>/gu, " ")
    .replaceAll(/\s+/gu, " ")
    .trim();

const button = (more: Partial<Parameters<typeof Button>[0]>) =>
  draw(h(Button, { label: "Show my QR", onPress: () => undefined, ...more }));

/** A colour as the browser writes it in a style. */
const written = (hex = "") =>
  `rgba(${[1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)).join(",")},1.00)`;

describe("a button with a sign before its words", () => {
  const sign = /<i data-icon="qr-code-outline" aria-hidden="true" color="(#\w{6})">/u;

  it("shows it in the colour of its words, and says nothing but the words", () => {
    for (const more of [{}, { kind: "quiet" }, { kind: "text" }, { disabled: true }] as const) {
      const drawn = button({ icon: "qr-code-outline", ...more });
      expect(drawn.search(sign)).toBeLessThan(drawn.indexOf("Show my QR"));
      expect(written(sign.exec(drawn)?.[1])).toBe(stylesIn(drawn).at(-1)?.["color"]);
      expect(drawn).not.toContain("aria-label");
    }
  });

  it("lets the coin turn in its place while a call runs", () => {
    expect(button({ icon: "qr-code-outline", busy: true })).not.toMatch(sign);
  });
});

describe("a text button", () => {
  it("is in quiet ink when it is muted: nobody is asked to press it", () => {
    const inks = [{}, { muted: true }].map(
      (more) => stylesIn(button({ kind: "text", ...more })).at(-1)?.["color"],
    );
    expect(new Set(inks).size).toBe(2);
  });
});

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
