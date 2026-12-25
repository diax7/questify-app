import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TwoLanguages } from "#src/components/organizer/TwoLanguages.tsx";

const draw = (given: Partial<ComponentProps<typeof TwoLanguages>>): string =>
  renderToStaticMarkup(
    createElement(TwoLanguages, {
      language: "en",
      labels: { ar: "Name in Arabic", en: "Name in English" },
      texts: { ar: "", en: "" },
      limit: 120,
      change: () => undefined,
      ...given,
    }),
  );

/** The tag of the field in this language. */
const field = (html: string, language: "ar" | "en"): string =>
  html.match(new RegExp(`<(?:input|textarea)[^>]*lang="${language}"[^>]*>`))?.[0] ?? "";

const NEITHER = "Write it in Arabic or English.";

describe("a text in both languages", () => {
  it("has both fields from the start, the page's own language first, each in its own direction", () => {
    const html = draw({});
    expect(html.indexOf('lang="en"')).toBeLessThan(html.indexOf('lang="ar"'));
    expect(field(html, "ar")).toContain('dir="rtl"');
    expect(field(html, "en")).toContain('dir="ltr"');
    const arabic = draw({ language: "ar" });
    expect(arabic.indexOf('lang="ar"')).toBeLessThan(arabic.indexOf('lang="en"'));
  });

  it("marks the empty field, which shows the words its players will see", () => {
    const html = draw({ texts: { ar: "", en: "Oasis gate" } });
    expect(html).toContain("Only in English");
    expect(field(html, "ar")).toContain("Oasis gate");
    expect(field(html, "ar")).toMatch(/aria-describedby="[^"]+-mark"/);
    expect(field(html, "en")).not.toContain("placeholder");
    expect(html).not.toContain("alert");
  });

  it("is quiet while neither is written, and when both are", () => {
    for (const texts of [
      { ar: "", en: "" },
      { ar: "بوابة الواحة", en: "Oasis gate" },
    ]) {
      expect(draw({ texts })).not.toContain("Only in");
    }
  });

  it("says one sentence under the pair when neither is written, and both fields point to it", () => {
    const html = draw({ error: "Give it a name" });
    expect(html.split(NEITHER)).toHaveLength(2);
    expect(html).not.toContain("Give it a name");
    expect(html.indexOf(NEITHER)).toBeGreaterThan(html.indexOf('lang="ar"'));
    const id = html.match(/<p id="([^"]+)"[^>]*role="alert"/)?.[1];
    for (const language of ["ar", "en"] as const) {
      expect(field(html, language)).toContain('aria-invalid="true"');
      expect(field(html, language)).toContain(`aria-describedby="${id}"`);
    }
  });

  it("says anything else under the field it is about", () => {
    const html = draw({ texts: { ar: "", en: "Oasis gate" }, error: "Too long" });
    expect(html).toContain("Too long");
    expect(html).not.toContain(NEITHER);
    expect(field(html, "en")).toContain('aria-invalid="true"');
    const arabic = draw({ texts: { ar: "س", en: "O" }, errors: { ar: "Too short" } });
    expect(field(arabic, "ar")).toContain('aria-invalid="true"');
    expect(field(arabic, "en")).not.toContain("aria-invalid");
  });

  it("marks nothing and lets nothing stand in where both languages are always kept", () => {
    const html = draw({ needsBoth: true, texts: { ar: "", en: "Terms" }, errors: { ar: "Write" } });
    expect(html).not.toContain("Only in");
    expect(field(html, "ar")).not.toContain("placeholder");
    expect(html).toContain("Write");
  });
});
