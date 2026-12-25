import { AVATARS, CURRENCY_ICONS } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { WEB_ART } from "#src/lib/art-names.ts";
import { playerLook } from "#src/lib/player-look.ts";
import { WORN_PICTURES, coinPicture, medalPicture, shutPicture } from "#src/lib/venue-art.ts";

describe("the pictures of the venue screens (CP19)", () => {
  it("loads whatever a player can wear before one comes: ten characters, twenty frames", () => {
    const loaded = WORN_PICTURES.map((name) => WEB_ART[name]);
    expect(new Set(loaded).size).toBe(30);
    expect(loaded).toHaveLength(30);
    for (const name of [...AVATARS, "chest", "sand-cat", "oryx", "horse"]) {
      const { figure, ring } = playerLook({ name, username: "sara", frame: "frame-20" });
      expect(loaded, name).toContain(figure?.src);
      expect(loaded).toContain(ring);
    }
  });

  it("has a coin for every currency and a medal for the first three places only", () => {
    expect(new Set(CURRENCY_ICONS.map(coinPicture)).size).toBe(CURRENCY_ICONS.length);
    expect([1, 2, 3].map(medalPicture)).toEqual([
      "/art/medal-gold.webp",
      "/art/medal-silver.webp",
      "/art/medal-bronze.webp",
    ]);
    expect(medalPicture(4)).toBeNull();
    expect(medalPicture(0)).toBeNull();
  });

  it("waits with a paused quest and closes the gate on every other", () => {
    expect(shutPicture("paused")).toBe("guide-wait");
    for (const shut of ["ended", "not_started", "hidden", "method_off", "feature_off", "new"]) {
      expect(shutPicture(shut), shut).toBe("gate-closed");
    }
  });
});
