import { describe, expect, it } from "vitest";
import {
  SCREEN_SCENES_DEFAULT,
  SCREEN_SCENES_OFFERED,
  joinSceneSchema,
  sponsorsSceneSchema,
} from "@questify/shared";

describe("the scenes of a big screen", () => {
  it("offers the default ones, in their own order", () => {
    expect(SCREEN_SCENES_OFFERED.filter((scene) => scene !== "photo")).toEqual(
      SCREEN_SCENES_DEFAULT,
    );
  });

  it("reads a join scene with its code, or with why it has none", () => {
    expect(joinSceneSchema.parse({ shut: null, code: "OASIS1", size: "big" })).toEqual({
      shut: null,
      code: "OASIS1",
    });
    const closed = { shut: "not_open", closed: "not_open" };
    expect(joinSceneSchema.parse(closed)).toEqual(closed);
    expect(joinSceneSchema.safeParse({ shut: null }).success).toBe(false);
    expect(joinSceneSchema.safeParse({ shut: "tired", closed: "tired" }).success).toBe(false);
  });

  it("reads sponsors with and without a logo, or why there are none", () => {
    const name = { ar: "قهوة الواحة", en: "Oasis Coffee" };
    const answer = {
      shut: null,
      sponsors: [
        { name, tier: "gold", logo: "https://photos.questify.test/logo" },
        { name, tier: "partner", logo: null },
      ],
    };
    expect(sponsorsSceneSchema.parse(answer)).toEqual(answer);
    expect(sponsorsSceneSchema.parse({ shut: "event_ended" })).toEqual({ shut: "event_ended" });
    expect(
      sponsorsSceneSchema.safeParse({ shut: null, sponsors: [{ name, tier: "tin", logo: null }] })
        .success,
    ).toBe(false);
  });
});
