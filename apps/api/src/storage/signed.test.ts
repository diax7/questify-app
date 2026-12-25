import { describe, expect, it } from "vitest";
import { createMediaStore } from "#src/storage/media-store";
import { PHOTO_URL_SECONDS, signedPhotos } from "#src/storage/signed";
import { fakePool } from "#test/support/fake-pool";

const NOW = 1_800_000_000_000;
const at = (kind: string) =>
  `o/11111111-1111-4111-8111-111111111111/e/22222222-2222-4222-8222-222222222222/${kind}/33333333-3333-4333-8333-333333333333.jpg`;
const storeAt = (now: () => number) =>
  createMediaStore(fakePool(() => ({})).pool, {
    origin: "https://api.example.test",
    secret: "p".repeat(32),
    now,
  });
const store = storeAt(() => NOW);

/** A player's photo in a list (T-301b): the photo and its small copy, each a link of its own that the media route opens. */
describe("the links of a player's photo", () => {
  it("signs the photo and its small copy for the same five minutes, each for its own key only", () => {
    const { photoUrl, photoSmallUrl, photoExpiresAt } = signedPhotos(store, at("submission"));
    const [large, small] = [photoUrl, photoSmallUrl].map((url) => new URL(String(url)));
    expect(large?.pathname).toBe(`/v1/media/${at("submission")}`);
    expect(small?.pathname).toBe(`/v1/media/${at("submissionsmall")}`);
    expect(photoExpiresAt).toEqual(new Date(NOW + PHOTO_URL_SECONDS * 1000));
    const opens = (key: string, link: URL | undefined) =>
      store.checkLink(key, link?.searchParams.get("e"), link?.searchParams.get("s"));
    expect(small?.searchParams.get("e")).toBe(large?.searchParams.get("e"));
    expect([opens(at("submission"), large), opens(at("submissionsmall"), small)]).toEqual([
      true,
      true,
    ]);
    expect([opens(at("submission"), small), opens(at("submissionsmall"), large)]).toEqual([
      false,
      false,
    ]);
  });

  it("ends both links in the same second, also when a second passes between the two", () => {
    let time = NOW;
    const moving = storeAt(() => (time += 1000));
    const { photoUrl, photoSmallUrl, photoExpiresAt } = signedPhotos(moving, at("submission"));
    const ends = [photoUrl, photoSmallUrl].map((url) =>
      Number(new URL(String(url)).searchParams.get("e")),
    );
    const end = Number(photoExpiresAt) / 1000;
    expect(ends).toEqual([end, end]);
  });

  it("gives no link without a photo, and none on a server that stores no photos", () => {
    const none = { photoUrl: null, photoSmallUrl: null, photoExpiresAt: null };
    expect(signedPhotos(store, null)).toEqual(none);
    expect(signedPhotos(undefined, at("submission"))).toEqual(none);
  });
});
