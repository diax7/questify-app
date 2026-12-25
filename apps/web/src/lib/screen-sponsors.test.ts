import type { SponsorTier } from "@questify/shared";
import { describe, expect, it } from "vitest";
import type { ScreenSponsor } from "#src/lib/big-screen.ts";
import { sponsorLine, sponsorPages } from "#src/lib/screen-sponsors.ts";

const sponsors = (tier: SponsorTier, count: number): readonly ScreenSponsor[] =>
  Array.from({ length: count }, (_, index) => ({
    name: { ar: null, en: `${tier} ${index + 1}` },
    tier,
    logo: null,
  }));

const plain = (line: string) => line.replaceAll(/[\u2068\u2069]/g, "").split("  ·  ");

const shape = (pages: ReturnType<typeof sponsorPages>) =>
  pages.map((rows) => rows.map((row) => `${row.key} x${row.sponsors.length}`));

describe("the pages of the sponsors scene", () => {
  it("stands the tiers in their order, whatever order they came in", () => {
    const pages = sponsorPages([...sponsors("gold", 2), ...sponsors("platinum", 1)], false);
    expect(shape(pages)).toEqual([["platinum:0 x1", "gold:0 x2"]]);
    expect(pages[0]?.[0]?.weight).toBeGreaterThan(pages[0]?.[1]?.weight ?? 0);
  });

  it("shares a tier evenly between its rows, so none is left with one plate", () => {
    expect(shape(sponsorPages(sponsors("partner", 6), false))).toEqual([
      ["partner:0 x3", "partner:1 x3"],
    ]);
    expect(shape(sponsorPages(sponsors("partner", 11), false))).toEqual([
      ["partner:0 x4", "partner:1 x4", "partner:2 x3"],
    ]);
  });

  it("opens another page when the heights no longer fit, and an upright screen holds more rows", () => {
    const all = [...sponsors("platinum", 2), ...sponsors("gold", 3), ...sponsors("silver", 4)];
    expect(shape(sponsorPages(all, false))).toEqual([
      ["platinum:0 x2"],
      ["gold:0 x3", "silver:0 x4"],
    ]);
    expect(shape(sponsorPages(sponsors("silver", 8), true))).toEqual([
      ["silver:0 x2", "silver:1 x2", "silver:2 x2", "silver:3 x2"],
    ]);
  });

  it("makes its pages even, so nobody stands alone on the last one", () => {
    const all = [
      ...sponsors("platinum", 1),
      ...sponsors("gold", 2),
      ...sponsors("silver", 3),
      ...sponsors("bronze", 3),
      ...sponsors("partner", 1),
    ];
    expect(shape(sponsorPages(all, true))).toEqual([
      ["platinum:0 x1", "gold:0 x2"],
      ["silver:0 x2", "silver:1 x1", "bronze:0 x3", "partner:0 x1"],
    ]);
  });

  it.each([true, false])("leaves nobody out of a hundred (upright: %s)", (upright) => {
    const all = [...sponsors("gold", 7), ...sponsors("bronze", 40), ...sponsors("partner", 53)];
    const shown = sponsorPages(all, upright).flatMap((rows) => rows.flatMap((row) => row.sponsors));
    expect(shown).toHaveLength(100);
    expect(new Set(shown.map((one) => one.name.en)).size).toBe(100);
  });

  it("has no page without a sponsor", () => {
    expect(sponsorPages([], false)).toEqual([]);
  });
});

describe("the line of sponsors at the foot", () => {
  const names = ["Najd Telecom", "Palm Bank", "Oasis Air", "Tuwaiq Coffee", "Diriyah Books"];

  it("holds as many names as one line takes, and the next turn goes on with the others", () => {
    expect(plain(sponsorLine(names, 0, false))).toEqual(names.slice(0, 4));
    expect(plain(sponsorLine(names, 1, false))).toEqual(["Diriyah Books"]);
    expect(plain(sponsorLine(names, 2, false))).toEqual(names.slice(0, 4));
  });

  it("holds fewer on an upright screen", () => {
    expect(plain(sponsorLine(names, 0, true))).toEqual(names.slice(0, 3));
  });

  it("gives a name that is longer than the line a line of its own", () => {
    const long = "The Royal Society of the Lanterns of the Old Town of Diriyah and Its Gardens";
    expect(plain(sponsorLine([long, "Palm Bank"], 0, false))).toEqual([long]);
  });

  it("keeps each name's own direction beside the others", () => {
    expect(sponsorLine(["Palm Bank", "بنك النخيل"], 0, false)).toBe(
      "\u2068Palm Bank\u2069  ·  \u2068بنك النخيل\u2069",
    );
  });

  it("is empty without a sponsor", () => {
    expect(sponsorLine([], 3, false)).toBe("");
  });
});
