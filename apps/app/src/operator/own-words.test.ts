import { draw, stylesIn } from "#src/testing/draw.ts";
import { createElement as h } from "react";
import { describe, expect, it } from "vitest";

const { OwnWords } = await import("#src/operator/OwnWords.tsx");

/** How the words lie: the side of their box, and the way they run themselves. */
const lies = (text: string, language: "ar" | "en") => {
  const html = draw(h(OwnWords, { text }), { language });
  const [, box] = [...html.matchAll(/<div[^>]*dir="(ltr|rtl)"/gu)].at(-1) ?? [];
  const run = stylesIn(html).findLast(
    (style) => "writing-direction" in style || "direction" in style,
  );
  return { box, run: run?.["writing-direction"] ?? run?.["direction"] };
};

describe("what a person wrote", () => {
  it("runs the way its own letters do, on a page in either language", () => {
    for (const language of ["ar", "en"] as const) {
      expect(lies("Lightning.", language)).toEqual({ box: "ltr", run: "ltr" });
      expect(lies("برق", language)).toEqual({ box: "rtl", run: "rtl" });
      // A number or a sign in front says nothing about the words.
      expect(lies("3. برق 88", language)).toEqual({ box: "rtl", run: "rtl" });
    }
  });
});
