import { describe, expect, it } from "vitest";
import { IMAGE_SIZES, eventImagePath, teamImagePath } from "#src/images/images";
import { publicPicturePath } from "#src/join/invitation";

describe("where a picture is", () => {
  it("is one steady address for the picture itself, by which phones keep it", () => {
    expect(eventImagePath("e1", "i1")).toBe("/v1/events/e1/images/i1");
    expect(teamImagePath("o1", "e1", "i1")).toBe("/v1/organizers/o1/events/e1/images/i1");
    expect(publicPicturePath("ABC", "banner")).toBe("/v1/public/events/ABC/images/banner");
  });

  it("is the same address with the size's name for each size, so a cache tells them apart", () => {
    expect(IMAGE_SIZES).toEqual(["small"]);
    for (const size of IMAGE_SIZES) {
      expect(eventImagePath("e1", "i1", size)).toBe(`${eventImagePath("e1", "i1")}?size=${size}`);
      expect(teamImagePath("o1", "e1", "i1", size)).toBe(
        `${teamImagePath("o1", "e1", "i1")}?size=${size}`,
      );
      expect(publicPicturePath("ABC", "banner", size)).toBe(
        `${publicPicturePath("ABC", "banner")}?size=${size}`,
      );
    }
  });
});
