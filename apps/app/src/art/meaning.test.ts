import {
  ACHIEVEMENT_TIERS,
  AVATARS,
  NOTIFICATION_TARGETS,
  QUEST_TYPE_NAMES,
  TICKET_KINDS,
} from "@questify/shared";
import { describe, expect, it } from "vitest";
import {
  badgeArt,
  characterArt,
  coverArt,
  crestArt,
  FAMILIES,
  frameArt,
  HELP_ART,
  IDEA_ART,
  MEDAL_ART,
  noticeArt,
  pictureKind,
  printArt,
  QUEST_ART,
  questArt,
  rankArt,
  rewardArt,
} from "#src/art/meaning.ts";

const named = (en: string, ar = "") => ({ name: { ar, en } });

/** Keys a careless lookup would answer: from every object, or from no catalogue. */
const STRANGE = ["toString", "constructor", "", "gryphon", null, undefined];

describe("what each picture means", () => {
  it("gives no picture two ideas", () => {
    const owners = new Map<string, string[]>();
    for (const [family, pictures] of Object.entries(FAMILIES))
      for (const picture of pictures) owners.set(picture, [...(owners.get(picture) ?? []), family]);
    expect([...owners].filter(([, families]) => families.length > 1)).toEqual([]);
  });

  it("knows every quest type, and shows a pack for one a newer server adds", () => {
    expect(QUEST_TYPE_NAMES.filter((type) => !(type in QUEST_ART))).toEqual([]);
    expect(questArt("quiz").icon).toBe("quest-quiz");
    expect(questArt("hologram").icon).toBe("backpack");
  });

  it("shows the pinned print for a quest that asks for a photo, and the letter for an answer in words", () => {
    const kinds = [["photo"], ["text"], ["text", "photo"], ["voice"]];
    const icons = kinds.map((accepts) => {
      const kind = pictureKind({ type: "submission", submission: { accepts } });
      return questArt(kind).icon;
    });
    expect(icons).toEqual(["photo", ...Array.from({ length: 3 }, () => "quest-submission")]);
    expect(questArt("photo")).toMatchObject({ scene: "scene-photo", seal: "seal-photo" });
    // An older server does not say what the answer can be, and no other type asks.
    expect(pictureKind({ type: "submission", submission: null })).toBe("submission");
    expect(pictureKind({ type: "scan_qr" })).toBe("scan_qr");
  });

  it("lets the seal of a quest it does not know say only that it is done", () => {
    expect(questArt("hologram").seal).toBe(IDEA_ART.done);
    expect(Object.values(QUEST_ART).map((quest) => quest.seal)).not.toContain(IDEA_ART.done);
  });

  it("gives the first three places a medal and every other place its number", () => {
    expect([1, 2, 3, 4, 0].map(rankArt)).toEqual([
      "medal-gold",
      "medal-silver",
      "medal-bronze",
      null,
      null,
    ]);
    expect(ACHIEVEMENT_TIERS.map((tier) => MEDAL_ART[tier])).toHaveLength(3);
  });

  it("shows a reward as the thing its name says, then by its section, then by its kind", () => {
    expect(rewardArt({ ...named("Arabic coffee"), kind: "item", section: "merch" })).toBe(
      "reward-coffee",
    );
    expect(rewardArt({ ...named("", "دبوس نحاسي"), kind: "item", section: null })).toBe(
      "reward-pin",
    );
    expect(rewardArt({ ...named("Canvas bag"), kind: "item", section: "merch" })).toBe(
      "reward-merch",
    );
    expect(rewardArt({ ...named("Backstage"), kind: "experience", section: "food" })).toBe(
      "reward-ticket",
    );
    expect(rewardArt({ ...named("Mystery"), kind: "item", section: "featured" })).toBe(
      "reward-gift",
    );
    for (const strange of ["toString", "constructor"]) {
      expect(rewardArt({ ...named("Mystery"), kind: strange })).toBe("reward-gift");
      expect(rewardArt({ ...named("Mystery"), kind: "item", section: strange })).toBe(
        "reward-gift",
      );
    }
  });

  it("shows a badge only for a key it has a picture of", () => {
    expect(badgeArt("ach-summit")).toBe("badge-summit");
    expect(badgeArt("constructor")).toBeNull();
  });
});

describe("what a player wears", () => {
  it("has a picture of every avatar and of every character a level gives", () => {
    const everybody = [...AVATARS, "chest", "sand-cat", "oryx", "horse"];
    const pictures = everybody.map(characterArt);
    expect(pictures).not.toContain(null);
    expect(new Set(pictures).size).toBe(everybody.length);
    expect(STRANGE.map(characterArt)).toEqual(STRANGE.map(() => null));
  });

  it("has twenty frames, each its own, and none for a key it does not know", () => {
    const keys = Array.from({ length: 20 }, (_, at) => `frame-${String(at + 1).padStart(2, "0")}`);
    expect(keys.map(frameArt)).toEqual(keys);
    expect(["frame-00", "frame-21", ...STRANGE].map(frameArt)).toEqual(
      ["frame-00", "frame-21", ...STRANGE].map(() => null),
    );
  });

  it("changes the crest at levels 6, 12, 18 and 25", () => {
    const crests = Array.from({ length: 30 }, (_, at) => crestArt(at + 1));
    const changes = crests.flatMap((crest, at) =>
      crest === crests[at - 1] ? [] : [`${at + 1} ${crest}`],
    );
    expect(changes).toEqual([
      "1 crest-wood",
      "6 crest-copper",
      "12 crest-silver",
      "18 crest-gold",
      "25 crest-emerald",
    ]);
    expect([0, -1, 99].map(crestArt)).toEqual(["crest-wood", "crest-wood", "crest-emerald"]);
  });
});

describe("what has no picture of its own", () => {
  it("prints the picture an event has on its card, and the same one every time", () => {
    const events = ["Sea", "Desert", "Garden", "Campus", "Summit", "Souk"].map((en) => ({
      id: en,
      name: { ar: null, en },
    }));
    for (const event of events)
      expect(printArt(event)).toBe(coverArt(event).replace("cover-", "ink-"));
    expect(new Set(events.map(printArt)).size).toBe(6);
  });

  it("has a picture for everything a person can ask for help with", () => {
    expect(Object.keys(HELP_ART).toSorted()).toEqual([...TICKET_KINDS].toSorted());
    expect(new Set(Object.values(HELP_ART)).size).toBe(TICKET_KINDS.length);
  });

  it("shows on a notice what it is about, and a bell only for a kind it does not know", () => {
    const silent = [...NOTIFICATION_TARGETS.keys()].filter(
      (kind) => noticeArt(kind) === IDEA_ART.notice,
    );
    expect(silent).toEqual([]);
    expect(noticeArt("poll_sent")).toBe(QUEST_ART.vote.icon);
    expect(["moon_landing", "toString"].map(noticeArt)).toEqual([IDEA_ART.notice, IDEA_ART.notice]);
  });
});
