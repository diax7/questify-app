import { draw } from "#src/testing/draw.ts";
import { wordsOf } from "#src/testing/souk.ts";
import { DEFAULT_TERMS, type Language } from "@questify/shared";
import { createElement as h } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("#src/api/app-session.ts", () => ({ api: {}, keyValueStore: {} }));
vi.mock("#src/platform/sound.ts", () => ({ sounds: { cue: () => undefined } }));
vi.mock("#src/platform/haptics.ts", () => ({}));
vi.mock("#src/event/EventContext.tsx", () => ({ useTerms: () => DEFAULT_TERMS }));
vi.mock("#src/souk/Strip.tsx", () => ({
  Strip: ({ art }: Readonly<{ art: string }>) => h("i", { "data-strip": art }),
}));

const { StallSign } = await import("#src/souk/StallSign.tsx");

const sign = (section: string, language: Language = "en") =>
  draw(h(StallSign, { section, width: 390 }), { language });
const clothOf = (html: string) => /data-strip="([^"]+)"/u.exec(html)?.[1];

describe("the sign of a stall", () => {
  it("is its name, in front of the cloth of its own kind", () => {
    for (const [section, en, ar] of [
      ["featured", "Featured", "مميزة"],
      ["merch", "Merch", "منتجات"],
      ["food", "Food", "طعام"],
      ["experiences", "Experiences", "تجارب"],
    ] as const) {
      const html = sign(section);
      expect(clothOf(html)).toBe(`valance-${section}`);
      expect(html).toMatch(/role="heading"|<h\d/u);
      expect([wordsOf(html), wordsOf(sign(section, "ar"))]).toEqual([en, ar]);
    }
  });

  it("is the name alone for a kind a newer server adds, whatever it is called", () => {
    for (const section of ["workshops", "toString", "constructor"]) {
      const html = sign(section);
      expect(clothOf(html)).toBeUndefined();
      expect(wordsOf(html)).toBe(section);
    }
  });
});
