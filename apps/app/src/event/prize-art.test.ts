import { describe, expect, it } from "vitest";
import { placeArt, prizeArt } from "#src/event/prize-art.ts";

const prize = (rankFrom: number, rankTo: number, en: string, ar = "", kind = "item") => ({
  rankFrom,
  rankTo,
  name: { ar, en },
  kind,
});

describe("the picture of something to win", () => {
  it("is that very thing where its name says so in either language, else a wrapped box", () => {
    expect(prizeArt({ ar: "دبوس فانوس نحاسي", en: null })).toBe("reward-pin");
    expect(prizeArt({ ar: null, en: "Arabic coffee" })).toBe("reward-coffee");
    expect(prizeArt({ ar: "مفاجأة", en: "Surprise" })).toBe("reward-gift");
  });
});

describe("the picture of a prize of the ranking", () => {
  it("is the medal of its place, and of the first of its places while all of them have one", () => {
    expect(placeArt(prize(1, 1, "The golden lantern"))).toBe("medal-gold");
    expect(placeArt(prize(2, 3, "The silver lantern"))).toBe("medal-silver");
    expect(placeArt(prize(3, 3, "The copper lantern"))).toBe("medal-bronze");
    expect(placeArt(prize(1, 3, "Dinner by the fire"))).toBe("medal-gold");
  });

  it("is the thing itself once a place without a medal wins it too", () => {
    expect(placeArt(prize(4, 10, "Trail gift box"))).toBe("reward-gift");
    expect(placeArt(prize(3, 10, "Coffee for two"))).toBe("reward-coffee");
    expect(placeArt(prize(11, 20, "Night walk", "جولة ليلية", "experience"))).toBe("reward-ticket");
  });

  it("differs for every prize of a usual list", () => {
    const list = [
      prize(1, 1, "The golden lantern"),
      prize(2, 3, "The silver lantern"),
      prize(4, 10, "Trail gift box"),
      prize(11, 30, "Brass lantern pin"),
    ].map(placeArt);
    expect(new Set(list).size).toBe(list.length);
  });
});
