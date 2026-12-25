import type { TeamSponsor } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { carried } from "#src/lib/quest-trail.ts";
import { intoTier, tierIn, tierKeys, tiersAround } from "#src/lib/sponsor-tiers.ts";

const sponsor = (id: string, tier: TeamSponsor["tier"]): TeamSponsor => ({
  id,
  nameAr: null,
  nameEn: id,
  tier,
  booth: null,
  tags: [],
});

const keys = tierKeys([sponsor("a", "gold"), sponsor("b", "gold"), sponsor("c", "partner")]);

describe("the sponsors under their tiers", () => {
  it("has every tier in the line, the empty ones too", () => {
    expect(keys.map((key) => (key.length === 1 ? key : "|"))).toEqual([
      "|",
      "|",
      "a",
      "b",
      "|",
      "|",
      "|",
      "c",
    ]);
  });

  it("knows the tier a sponsor stands in after it was carried", () => {
    expect(tierIn(keys, "a")).toBe("gold");
    expect(tierIn(carried(keys, "a", 1), "a")).toBe("platinum");
    expect(tierIn(carried(keys, "a", 0), "a")).toBe("platinum");
    expect(tierIn(carried(keys, "a", keys.length), "a")).toBe("partner");
    expect(tierIn(keys, "nobody")).toBeUndefined();
  });

  it("puts a sponsor at the end of another tier", () => {
    const moved = intoTier(keys, "c", "gold");
    expect(moved.indexOf("c")).toBe(moved.indexOf("b") + 1);
    expect(tierIn(moved, "c")).toBe("gold");
    expect(intoTier(keys, "a", "partner").at(-1)).toBe("a");
  });

  it("has no tier above the first and none under the last", () => {
    expect(tiersAround("platinum")).toEqual({ above: undefined, below: "gold" });
    expect(tiersAround("partner")).toEqual({ above: "bronze", below: undefined });
  });
});
