import { describe, expect, it } from "vitest";
import { pictureIdsIn } from "./pictures";

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;

describe("the pictures a phone will ask for", () => {
  it("are found wherever an answer names one, each once and in order", () => {
    const answers = {
      "/v1/events/e/config": {
        branding: { accent: null, logo: id(1), banner: id(2) },
        layout: {
          content: { banner: [{ title: { ar: "", en: "" }, image: id(3) }, { image: id(1) }] },
        },
      },
      "/v1/events/e/maps": { maps: [{ id: id(9), image: { id: id(4), width: 4, height: 3 } }] },
      "/v1/events/e/shop": { rewards: [{ id: id(8), image: null }, { image: id(5) }] },
    };
    expect(pictureIdsIn(answers)).toEqual([id(1), id(2), id(3), id(4), id(5)]);
  });

  it("are never something else that happens to have such a name", () => {
    expect(pictureIdsIn({ image: "photo.png", logo: true, banner: [], id: id(1) })).toEqual([]);
    expect(pictureIdsIn(undefined)).toEqual([]);
  });
});
