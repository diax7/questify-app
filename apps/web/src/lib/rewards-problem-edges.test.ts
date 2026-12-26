import { describe, expect, it } from "vitest";
import { blankReward, rewardProblems } from "#src/lib/rewards.ts";

describe("rewardProblems edges", () => {
  const fine = { ...blankReward(), nameAr: "قبعة" };

  it("takes a name in either language and reports every failing field in order", () => {
    expect(rewardProblems(fine)).toEqual([]);
    expect(rewardProblems({ ...fine, nameAr: " ", nameEn: "" })).toEqual(["name"]);
    expect(rewardProblems({ ...fine, price: 0, stock: -1 })).toEqual(["price", "stock"]);
    expect(rewardProblems({ ...fine, stock: -1, perPlayerLimit: "0" })).toEqual([
      "stock",
      "perPlayerLimit",
    ]);
    expect(rewardProblems({ ...fine, perPlayerLimit: "0", opensAt: "b", closesAt: "a" })).toEqual([
      "perPlayerLimit",
      "opensAt",
      "closesAt",
    ]);
  });

  it("keeps the range ends and skips stock for a digital reward", () => {
    expect(rewardProblems({ ...fine, price: 1 })).toEqual([]);
    expect(rewardProblems({ ...fine, price: 1_000_000 })).toEqual([]);
    expect(rewardProblems({ ...fine, stock: 100_000 })).toEqual([]);
    expect(rewardProblems({ ...fine, stock: 100_001 })).toEqual(["stock"]);
    expect(rewardProblems({ ...fine, perPlayerLimit: "1" })).toEqual([]);
    expect(rewardProblems({ ...fine, perPlayerLimit: "100" })).toEqual([]);
    expect(rewardProblems({ ...fine, kind: "digital", stock: -5 })).toEqual([]);
    expect(rewardProblems({ ...fine, kind: "digital", stock: -5 }, 3)).toEqual([]);
  });

  it("names the time that is none: a year typed with two digits is the year 26", () => {
    expect(rewardProblems({ ...fine, opensAt: "0026-12-25T18:00" })).toEqual(["opensAt"]);
    expect(rewardProblems({ ...fine, closesAt: "0026-12-25T18:00" })).toEqual(["closesAt"]);
  });

  it("compares the window only when both ends are set, and refuses an equal one", () => {
    expect(rewardProblems({ ...fine, opensAt: "2030-01-01T10:00", closesAt: "" })).toEqual([]);
    expect(rewardProblems({ ...fine, opensAt: "", closesAt: "2030-01-01T10:00" })).toEqual([]);
    const both = { ...fine, opensAt: "2030-01-01T10:00" };
    expect(rewardProblems({ ...both, closesAt: "2030-01-01T10:00" })).toEqual(["closesAt"]);
    expect(rewardProblems({ ...both, closesAt: "2030-01-01T10:01" })).toEqual([]);
  });
});
