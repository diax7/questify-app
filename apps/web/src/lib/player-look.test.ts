import { AVATARS } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { AVATAR_ART, EARNED_CHARACTERS } from "#src/lib/art-meaning.ts";
import { WEB_ART } from "#src/lib/art-names.ts";
import { crestLook, faceLook, playerLook } from "#src/lib/player-look.ts";

const FOX = { name: "fox", username: "sara" };
const FOX_ART = WEB_ART["avatar-fox"];
const FRAME_ART = WEB_ART["frame-07"];
const figureOf = (name: string) => playerLook({ name, username: "sara" }).figure;
const letterOf = (username: string) => playerLook({ name: "dragon", username }).letter;

describe("what stands for a player", () => {
  it("is the character they wear, free or earned, each with a picture of its own", () => {
    const keys = [...AVATARS, ...Object.keys(EARNED_CHARACTERS)];
    const names = [...Object.values(AVATAR_ART), ...Object.values(EARNED_CHARACTERS)];
    const pictures = keys.map((key) => figureOf(key)?.src);
    expect(pictures).toEqual(names.map((name) => WEB_ART[name]));
    expect(new Set(pictures).size).toBe(10);
  });

  it("is the first letter of their name for a character a newer server adds", () => {
    for (const key of ["dragon", "", "toString", "__proto__", "../fox"]) {
      expect(playerLook({ name: key, username: "sara" }), key).toEqual({
        figure: null,
        letter: "S",
        ring: null,
      });
    }
    expect(["  عمر", "👑king"].map(letterOf)).toEqual(["ع", "👑"]);
  });

  it("is the outline of a person, and no letter, for somebody without a name", () => {
    expect(["", "  "].map(letterOf)).toEqual([null, null]);
  });

  it("is their own picture before any character, and the character once that is gone", () => {
    const photo = "/media/sara.webp";
    expect(playerLook({ ...FOX, photo }).figure).toEqual({ src: photo, stand: null });
    expect(playerLook({ ...FOX, photo }, [photo]).figure?.src).toBe(FOX_ART);
    expect(playerLook({ ...FOX, photo }, [photo, FOX_ART]).figure).toBeNull();
    expect(playerLook({ ...FOX, photo: "" }).figure?.src).toBe(FOX_ART);
  });

  it("stands in the frame they wear, whatever stands in it", () => {
    expect(playerLook({ ...FOX, frame: "frame-07" }).ring).toBe(FRAME_ART);
    expect(playerLook({ name: "dragon", username: "sara", frame: "frame-07" })).toEqual({
      figure: null,
      letter: "S",
      ring: FRAME_ART,
    });
  });

  it("has no frame when none is worn, a server from before says nothing, or the key is unknown", () => {
    for (const frame of [undefined, null, "", "frame-99", "mark", "avatar-fox"]) {
      expect(playerLook({ ...FOX, frame }).ring, String(frame)).toBeNull();
    }
    expect(playerLook(FOX).ring).toBeNull();
  });

  it("does without a picture that could not be loaded, each on its own", () => {
    const worn = { ...FOX, frame: "frame-07" };
    expect(playerLook(worn, [FOX_ART])).toEqual({ figure: null, letter: "S", ring: FRAME_ART });
    expect(playerLook(worn, [FRAME_ART])).toMatchObject({ figure: { src: FOX_ART }, ring: null });
  });

  it("hangs in the middle of its round as a thing, and as one that nobody has measured", () => {
    expect(figureOf("lantern")?.stand).toEqual({ tall: 0.8, drop: 0 });
    expect(playerLook({ ...FOX, frame: "frame-07" }).figure?.stand).toEqual(figureOf("fox")?.stand);
  });

  it("has its head inside the round and, as a bust, no gap under it", () => {
    for (const key of ["falcon", "fox", "camel", "owl", "sand-cat", "oryx", "horse"]) {
      const { tall, drop } = figureOf(key)?.stand ?? { tall: 0, drop: 0 };
      expect(0.5 + drop - tall / 2, key).toBeGreaterThanOrEqual(0);
      expect(0.5 + drop + tall / 2, key).toBeGreaterThan(1);
    }
  });
});

describe("a character in its round", () => {
  it("fills the picture alone, and leaves a frame its ring", () => {
    expect(faceLook("avatar-fox", 100, false).round).toBe(100);
    expect(faceLook("avatar-fox", 100, true).round).toBeCloseTo(71);
  });

  it("rises from the lower edge as a bust, and hangs in the middle as a thing", () => {
    const bust = faceLook("avatar-horse", 100, false);
    expect(bust.tall / 2 + bust.drop).toBeGreaterThan(bust.round / 2);
    const thing = faceLook("avatar-lantern", 100, false);
    expect(thing).toMatchObject({ tall: 80, drop: 0 });
  });

  it("stands smaller in the middle when nobody has said how it stands", () => {
    expect(faceLook("backpack", 50, false)).toEqual({ round: 50, tall: 36, drop: 0 });
  });
});

describe("a crest", () => {
  it("is a little higher than wide, with the number on its boss", () => {
    const { height, middle } = crestLook(90);
    expect(height).toBeCloseTo(100);
    expect(middle).toBeCloseTo(54.8);
  });

  it("never writes its number smaller than the page's smallest text", () => {
    expect(crestLook(28).digits).toBe(14);
    expect(crestLook(100).digits).toBeCloseTo(36);
  });
});
