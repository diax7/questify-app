import type { PublicPrize } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { isShortPodium, nameIn, prizeArt } from "#src/lib/podium.ts";

const prize = (rankFrom: number, en: string, ar = "جائزة", rankTo = rankFrom): PublicPrize => ({
  rankFrom,
  rankTo,
  kind: "item",
  name: { ar, en },
});

describe("the prizes of the ranking", () => {
  it("gives the first three places their medal and every other place the wrapped gift", () => {
    expect([1, 2, 3, 4, 10].map((rank) => prizeArt(prize(rank, "Surprise")))).toEqual([
      "medal-gold",
      "medal-silver",
      "medal-bronze",
      "reward-gift",
      "reward-gift",
    ]);
  });

  it("shows the thing itself for a prize of several places, never the medal of one of them", () => {
    expect(prizeArt(prize(1, "Coffee for two", "قهوة لشخصين", 3))).toBe("reward-coffee");
    expect(prizeArt(prize(2, "Surprise", "مفاجأة", 3))).toBe("reward-gift");
    expect(prizeArt({ ...prize(4, "Night walk"), kind: "experience" })).toBe("reward-ticket");
  });

  it("calls a prize what the page's language has, else what the other has", () => {
    expect(nameIn({ ar: "فانوس", en: "Lantern" }, "ar")).toBe("فانوس");
    expect(nameIn({ ar: "", en: "Lantern" }, "ar")).toBe("Lantern");
    expect(nameIn({ ar: "فانوس", en: "" }, "en")).toBe("فانوس");
  });

  it("puts three short names side by side on a phone, and no name that would break there", () => {
    const short = [prize(1, "The golden lantern"), prize(2, "Headphones"), prize(3, "Gift box")];
    expect(isShortPodium(short, "en")).toBe(true);
    const long = "Two nights for two people in AlUla";
    expect(isShortPodium([prize(1, long), ...short.slice(1)], "en")).toBe(false);
    expect(isShortPodium([prize(1, "Telecommunications")], "en")).toBe(false);
    // Only the podium's own prizes count, and only in the language the page is in.
    expect(isShortPodium([...short, prize(4, long)], "en")).toBe(true);
    expect(isShortPodium([prize(1, long)], "ar")).toBe(true);
  });
});
