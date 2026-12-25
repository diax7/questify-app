import { describe, expect, it } from "vitest";
import {
  MESSAGES,
  NO_OVERRIDES,
  createTranslator,
  type AchievementReward,
  type Language,
  type LevelRewards,
  type ProfileItem,
} from "@questify/shared";
import type { Translate } from "#src/i18n/words.ts";
import { levelProgress } from "#src/questify/level.ts";
import {
  levelOfRewards,
  nextReward,
  reachLine,
  stoneLabel,
  stonesOf,
  type Stone,
} from "#src/questify/journey.ts";

const translate = createTranslator(MESSAGES, NO_OVERRIDES);
const tIn =
  (language: Language): Translate =>
  (key, params) =>
    translate(key, language, params);

const item = (id: string, en: string, ar: string): ProfileItem => ({
  id,
  kind: "frame",
  name: { ar, en },
  visualKey: "frame-02",
});
const ring = item("level-2", "Green ring", "إطار أخضر");
const title = item("level-3", "Scout", "كشّاف");
const crown = item("level-4", "Crown", "تاج");

const rewards: LevelRewards = {
  level: {
    number: 3,
    title: { ar: "مستكشف", en: "Explorer" },
    xp: 350,
    levelFrom: 300,
    nextLevelAt: 600,
  },
  levels: [
    { level: 1, xpFrom: 0, item: null, owned: false },
    { level: 2, xpFrom: 100, item: ring, owned: true },
    { level: 3, xpFrom: 300, item: title, owned: true },
    { level: 4, xpFrom: 600, item: crown, owned: false },
    { level: 5, xpFrom: 1000, item: null, owned: false },
    { level: 6, xpFrom: 1500, item: ring, owned: false },
  ],
  achievements: [],
};

const wanderer = (patch: Partial<AchievementReward>): AchievementReward => ({
  id: "events-attended",
  name: { ar: "رحّالة", en: "Wanderer" },
  visualKey: "ach-first-steps",
  tier: "gold",
  item: ring,
  owned: false,
  earned: false,
  ...patch,
});

describe("the level trail", () => {
  it("marks each level reached, current or locked from the player's own level", () => {
    expect(stonesOf(rewards).map((stone) => stone.state)).toEqual([
      "reached",
      "reached",
      "current",
      "locked",
      "locked",
      "locked",
    ]);
  });

  it("keeps the curve's order and each level's item and ownership", () => {
    const stones = stonesOf(rewards);
    expect(stones.map((stone) => stone.level)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(stones[1]).toMatchObject({ item: ring, owned: true, xpFrom: 100 });
    expect(stones[3]).toMatchObject({ item: crown, owned: false });
  });

  it("is all reached or current for a player above a shortened curve, and has no next reward", () => {
    const above = { ...rewards, level: { ...rewards.level, number: 9 } };
    expect(stonesOf(above).every((stone) => stone.state === "reached")).toBe(true);
    expect(nextReward(stonesOf(above))).toBeNull();
  });

  it("finds the nearest level ahead that gives an item, skipping one that gives nothing", () => {
    expect(nextReward(stonesOf(rewards))).toEqual({ level: 4, item: crown });
    const skipping = { ...rewards, level: { ...rewards.level, number: 4 } };
    expect(nextReward(stonesOf(skipping))).toEqual({ level: 6, item: ring });
  });

  it("has no next reward at the top level", () => {
    const top = { ...rewards, level: { ...rewards.level, number: 6 } };
    expect(nextReward(stonesOf(top))).toBeNull();
  });
});

describe("the level bar", () => {
  it("is read by the profile's own progress rule", () => {
    expect(levelProgress(levelOfRewards(rewards))).toBeCloseTo(50 / 300, 5);
    expect(levelOfRewards(rewards).title).toEqual(rewards.level.title);
  });
});

describe("what a screen reader says", () => {
  const stones = stonesOf(rewards);
  const { xp } = rewards.level;
  const left = ({ xpFrom }: Stone) => xpFrom - xp;
  const empty = (state: Stone["state"]): Stone => ({ ...stones[4]!, state });

  it("names the level, the item and where the player stands, in the order they are seen", () => {
    const [, two, three, four] = stones;
    expect(stoneLabel(tIn("en"), "en", two!, xp)).toBe("Level 2, Green ring, Reached");
    expect(stoneLabel(tIn("en"), "en", three!, xp)).toBe("Level 3, Scout, You are here");
    expect(stoneLabel(tIn("en"), "en", four!, xp)).toBe(
      `Level 4, Crown, ${left(four!)}\u00a0XP to go`,
    );
    expect(stoneLabel(tIn("ar"), "ar", two!, xp)).toBe("المستوى 2، إطار أخضر، بلغته");
    expect(stoneLabel(tIn("ar"), "ar", three!, xp)).toBe("المستوى 3، كشّاف، أنت هنا");
    expect(stoneLabel(tIn("ar"), "ar", four!, xp)).toBe(
      `المستوى 4، تاج، بقي ${left(four!)}\u00a0XP`,
    );
  });

  it("calls level 1 the start", () => {
    expect(stoneLabel(tIn("en"), "en", stones[0]!, xp)).toBe("Level 1: where you start");
    expect(stoneLabel(tIn("ar"), "ar", stones[0]!, xp)).toBe("المستوى 1: نقطة البداية");
  });

  it("says only where the player stands at a later level that gives no item", () => {
    expect(stoneLabel(tIn("en"), "en", empty("current"), xp)).toBe("Level 5, You are here");
    expect(stoneLabel(tIn("en"), "en", empty("reached"), xp)).toBe("Level 5, Reached");
    expect(stoneLabel(tIn("ar"), "ar", empty("reached"), xp)).toBe("المستوى 5، بلغته");
  });

  it("never says that less than nothing is left to a post", () => {
    expect(stoneLabel(tIn("en"), "en", stones[3]!, 99_999)).toBe("Level 4, Crown, 0\u00a0XP to go");
  });

  it("says what to do to unlock an item, at the tier the achievement gives it", () => {
    expect(reachLine(tIn("en"), "en", wanderer({}))).toBe("Reach gold in Wanderer");
    expect(reachLine(tIn("en"), "en", wanderer({ tier: "bronze" }))).toBe(
      "Reach bronze in Wanderer",
    );
    expect(reachLine(tIn("ar"), "ar", wanderer({ tier: "silver" }))).toBe(
      "ابلغ الدرجة الفضية في إنجاز رحّالة",
    );
  });

  it("never names a price, a purchase or a currency of Questify", () => {
    const words = Object.entries(MESSAGES)
      .filter(([key]) => key.startsWith("journey.") || key === "nav.journey")
      .flatMap(([, text]) => [text.en, text.ar]);
    expect(words.length).toBeGreaterThan(10);
    for (const text of words) {
      expect(text).not.toMatch(/\b(buy|bought|get|price|cost|gems?|spend|purchase|pay)\b/i);
      expect(text).not.toMatch(/شراء|اشتر|سعر|جوهر|جواهر|ادفع|تكلفة/);
    }
  });
});
