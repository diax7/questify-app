import { describe, expect, it } from "vitest";
import { storyPages } from "#src/story/story-pages.ts";

const souvenir = {
  id: "palm",
  kind: "frame" as const,
  name: { ar: "إطار النخيل", en: "Palm frame" },
  visualKey: "frame-03",
  presentedBy: null,
};

describe("storyPages", () => {
  it("tells the whole evening in five pages", () => {
    expect(
      storyPages({
        questsDone: 3,
        rank: { state: "final", value: 2 },
        souvenirs: [souvenir],
      }),
    ).toEqual(["cover", "lanterns", "place", "souvenirs", "picture"]);
  });

  it("goes on to what there was: somebody who only came by has the cover and the picture", () => {
    expect(
      storyPages({ questsDone: 0, rank: { state: "unranked", value: null }, souvenirs: [] }),
    ).toEqual(["cover", "picture"]);
  });

  it("has a page for the place also while the results are not out yet", () => {
    expect(
      storyPages({ questsDone: 1, rank: { state: "pending", value: null }, souvenirs: [] }),
    ).toEqual(["cover", "lanterns", "place", "picture"]);
  });
});
