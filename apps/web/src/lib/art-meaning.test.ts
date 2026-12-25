import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  AVATAR_ART,
  BADGE_ART,
  CRESTS,
  CURRENCY_ART,
  EARNED_CHARACTERS,
  IDEA_ART,
  MEDAL_ART,
  NAMED_REWARDS,
  QUEST_ART,
  REWARD_ART,
  TAB_ART,
  badgeArt,
  characterArt,
  crestArt,
  frameArt,
  questArt,
  rewardArt,
} from "#src/lib/art-meaning.ts";

const APP = readFileSync(join(import.meta.dirname, "../../../app/src/art/meaning.ts"), "utf8");

/** A list of the app, read from its source (the app is another package). */
function listOf(list: string): string {
  const body = APP.slice(APP.indexOf(`const ${list}`));
  return body.slice(0, body.search(/\n[}\]]/));
}

/** The picture the app's list gives a key. */
function inApp(list: string, key: string): string | undefined {
  const line = listOf(list)
    .split("\n")
    .find((text) => text.trim().replaceAll('"', "").startsWith(`${key}:`));
  return line?.match(/(?:icon|"?[\w-]+"?): "([\w-]+)"/)?.[1];
}

describe("what the web's pictures stand for", () => {
  it.each([
    ["QUEST_ART", QUEST_ART],
    ["CURRENCY_ART", CURRENCY_ART],
    ["AVATAR_ART", AVATAR_ART],
    ["TAB_ART", TAB_ART],
    ["IDEA_ART", IDEA_ART],
    ["MEDAL_ART", MEDAL_ART],
    ["EARNED_CHARACTERS", EARNED_CHARACTERS],
    ["BADGE_ART", BADGE_ART],
    ["REWARD_ART", REWARD_ART],
  ] as const)("%s is the app's own list", (list, pictures) => {
    for (const [key, art] of Object.entries(pictures)) {
      expect(inApp(list, key), `${list}.${key}`).toBe(art);
    }
  });

  it("gives a level the crest the app gives it", () => {
    const crests = [...listOf("CRESTS").matchAll(/\[(\d+), "([\w-]+)"\]/g)];
    expect(crests.map(([, from, crest]) => [Number(from), crest])).toEqual(CRESTS);
    expect([1, 5, 6, 12, 18, 24, 25, 100].map(crestArt)).toEqual([
      "crest-wood",
      "crest-wood",
      "crest-copper",
      "crest-silver",
      "crest-gold",
      "crest-gold",
      "crest-emerald",
      "crest-emerald",
    ]);
  });

  it("has every frame of the app", () => {
    const frames = [...listOf("FRAMES").matchAll(/"(frame-\d\d)"/g)].map(
      ([, frame]) => frame ?? "",
    );
    expect(frames).toHaveLength(20);
    expect(frames.map(frameArt)).toEqual(frames);
  });

  it("has no picture for what a newer server adds to the catalogue", () => {
    expect([
      frameArt("frame-99"),
      frameArt("mark"),
      badgeArt("ach-new"),
      characterArt("toString"),
    ]).toEqual([null, null, null, null]);
    expect(characterArt("fox")).toBe("avatar-fox");
    expect(characterArt("oryx")).toBe("avatar-oryx");
  });

  it("knows a reward by the same names as the app", () => {
    const named = [...listOf("NAMED_REWARDS").matchAll(/\[\/(.+)\/i, "([\w-]+)"\]/g)];
    expect(named.map(([, pattern, art]) => [pattern, art])).toEqual(
      NAMED_REWARDS.map(([pattern, art]) => [pattern.source, art]),
    );
  });

  it.each([
    ["a pin, whatever it is sold as", "Lantern pin", null, "item", "merch", "reward-pin"],
    ["a coffee with an Arabic name only", null, "قهوة سعودية", "item", null, "reward-coffee"],
    ["food by its section", "Dates box", "علبة تمر", "item", "food", "reward-food"],
    ["an item in no section", "Notebook", null, "item", null, "reward-gift"],
    ["an item in a section without a picture", "Notebook", null, "item", "featured", "reward-gift"],
    ["an experience in any section", "Backstage", null, "experience", "food", "reward-ticket"],
    ["a digital reward", "Voucher", null, "digital", null, "reward-digital"],
    ["a kind this version does not know", "Thing", null, "toString", null, "reward-gift"],
  ])("draws %s", (_what, en, ar, kind, section, art) => {
    expect(rewardArt({ name: { ar, en }, kind, section })).toBe(art);
  });

  it("gives a quest type of a newer server the backpack", () => {
    expect(questArt("scan_qr")).toBe("quest-scan");
    expect(questArt("juggling")).toBe("backpack");
  });
});
