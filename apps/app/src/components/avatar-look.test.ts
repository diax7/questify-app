import { AVATARS, type Equipment } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { AVATAR_ART, characterArt, frameArt } from "#src/art/meaning.ts";
import { avatarLook, faceOf } from "#src/components/avatar-look.ts";

const item = (visualKey: string) => ({ visualKey }) as never;

const wearing = (character: string | null, frame: string | null = null): Equipment => ({
  character: character === null ? null : item(character),
  frame: frame === null ? null : item(frame),
  title: null,
});

const BUSTS = ["falcon", "fox", "camel", "owl", "sand-cat", "oryx", "horse"];
const THINGS = ["lantern", "explorer-hat", "chest"];

describe("the character an avatar shows", () => {
  it("is the one a player wears, else the one they chose", () => {
    expect(faceOf("fox", undefined)).toBe("avatar-fox");
    expect(faceOf("fox", wearing(null))).toBe("avatar-fox");
    expect(faceOf("fox", wearing("oryx"))).toBe("avatar-oryx");
  });

  it("falls back to the chosen one, then to a letter, for one a newer server adds", () => {
    expect(faceOf("fox", wearing("dragon"))).toBe("avatar-fox");
    expect(faceOf("dragon", wearing("toString"))).toBeNull();
    expect(avatarLook("dragon", "sara", 40, undefined)).toMatchObject({ face: null, letter: "S" });
    expect(avatarLook("dragon", "  عمر", 40, undefined).letter).toBe("ع");
    expect(avatarLook("dragon", "👑king", 40, undefined).letter).toBe("👑");
    expect(avatarLook("dragon", "", 40, undefined).letter).toBe("?");
  });
});

describe("how it stands", () => {
  it("fills the whole size without a frame, and the opening of a frame inside one", () => {
    expect(avatarLook("fox", "sara", 100, undefined)).toMatchObject({ frame: null, round: 100 });
    const framed = avatarLook("fox", "sara", 100, wearing(null, "frame-07"));
    expect(framed.frame).toBe("frame-07");
    expect(framed.round).toBe(71);
    expect(avatarLook("fox", "sara", 100, wearing(null, "frame-99")).round).toBe(100);
  });

  it("keeps every head inside the round, and lets no bust float above its lower edge", () => {
    for (const key of BUSTS) {
      const { face, round, tall, drop } = avatarLook("fox", "sara", 100, wearing(key));
      expect(face, key).toBe(characterArt(key));
      expect(round / 2 + drop - tall / 2, key).toBeGreaterThanOrEqual(0);
      expect(round / 2 + drop + tall / 2, key).toBeGreaterThan(round);
    }
  });

  it("hangs a thing whole in the middle", () => {
    for (const key of THINGS) {
      const { face, round, tall } = avatarLook("fox", "sara", 100, wearing(key));
      expect(face, key).toBe(characterArt(key));
      expect(tall, key).toBeLessThan(round);
    }
  });

  it("looks the same in every size", () => {
    const [small, large] = [40, 120].map((size) =>
      avatarLook("owl", "sara", size, wearing(null, "frame-01")),
    );
    expect(large!.tall / large!.round).toBeCloseTo(small!.tall / small!.round);
    expect(large!.drop / large!.round).toBeCloseTo(small!.drop / small!.round);
  });

  it("knows the six avatars and every frame the catalogue has", () => {
    expect(AVATARS.map((avatar) => faceOf(avatar, undefined))).toEqual(
      AVATARS.map((avatar) => AVATAR_ART[avatar]),
    );
    expect(avatarLook("fox", "sara", 40, wearing(null, "frame-20")).frame).toBe(
      frameArt("frame-20"),
    );
  });
});
