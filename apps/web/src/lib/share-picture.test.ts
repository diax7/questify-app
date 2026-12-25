import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { coverArt } from "#src/lib/covers.ts";
import { sharePictureOf } from "#src/lib/share-picture.ts";
import { SHARED_COVERS } from "#src/lib/site-pictures.ts";

const event = {
  id: "9a979d74-a3cb-4b69-9f4b-a3538e4f760f",
  joinCode: "LANTERN",
  name: { ar: "درب الفوانيس بالرياض", en: "Riyadh Lantern Trail" },
};
const pictureWith = (banner: string | null) =>
  sharePictureOf({ event, invitation: { branding: { banner } } });

describe("the picture of a shared link", () => {
  it("is the event's own banner, at a new address when the event gets a new one", () => {
    expect(pictureWith("5a2a1112cdd2")).toBe(
      "/v1/public/events/LANTERN/images/banner?v=5a2a1112cdd2",
    );
    expect(pictureWith("0b")).not.toBe(pictureWith("5a2a1112cdd2"));
  });

  it("is the event's cover without a banner", () => {
    expect(pictureWith(null)).toBe(SHARED_COVERS[coverArt(event)]);
  });

  it("has a JPEG of every cover an event can have", () => {
    const covers = Object.entries(SHARED_COVERS);
    expect(covers.map(([name]) => name)).toContain(coverArt(event));
    for (const [, address] of covers) {
      const file = readFileSync(join(import.meta.dirname, "..", "..", "public", address));
      expect([...file.subarray(0, 3)], address).toEqual([0xff, 0xd8, 0xff]);
    }
  });
});
