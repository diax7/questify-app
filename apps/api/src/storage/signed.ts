import type { ObjectStore } from "#src/storage/client";
import { keyInSize } from "#src/storage/small";

/** How long a signed photo read lasts (plan section 3.4): the team's queue fetches a new one after it. */
export const PHOTO_URL_SECONDS = 300;

export type SignedPhoto = Readonly<{ photoUrl: string | null; photoExpiresAt: Date | null }>;

const NO_PHOTO: SignedPhoto = { photoUrl: null, photoExpiresAt: null };

/**
 * A short read of one photo, for a key a seat-checked reader returned (never one a client sent), signed from `at` or
 * from now. Null without a key or a media store. Signing is pure computation (ADR-840), so it calls nothing outside.
 */
export function signedPhoto(
  storage: ObjectStore | undefined,
  key: string | null,
  at?: Date,
): SignedPhoto {
  if (storage === undefined || key === null) return NO_PHOTO;
  const signed = storage.signGet(key, PHOTO_URL_SECONDS, at);
  return { photoUrl: signed.url, photoExpiresAt: signed.expiresAt };
}

/** The same read of a picture for a place in a list: its small copy, or the picture itself where none was made. */
export const signedSmall = (
  storage: ObjectStore | undefined,
  key: string | null,
  at?: Date,
): SignedPhoto => signedPhoto(storage, key === null ? null : keyInSize(key, "small"), at);

/** A photo's link and its small copy's, for a row of a list. */
export type SignedPhotos = SignedPhoto & Readonly<{ photoSmallUrl: string | null }>;

/**
 * Both reads of one photo. The small one is signed from the moment the photo's was, so `photoExpiresAt` is the end of
 * both; it gives the photo where no copy was made.
 */
export function signedPhotos(storage: ObjectStore | undefined, key: string | null): SignedPhotos {
  const photo = signedPhoto(storage, key);
  if (photo.photoExpiresAt === null) return { ...photo, photoSmallUrl: null };
  const signedAt = new Date(photo.photoExpiresAt.getTime() - PHOTO_URL_SECONDS * 1000);
  return { ...photo, photoSmallUrl: signedSmall(storage, key, signedAt).photoUrl };
}

/** How long a photo wall URL lasts (plan section 7, M2): the screen reads its scene every 3 seconds. */
export const WALL_URL_SECONDS = 120;
const MINUTE_MS = 60_000;

/**
 * A wall photo's read, signed from the start of the current minute, so every read within one minute answers the same URL
 * (the screen and the app keep a loaded picture; plan section 7, M2). It lasts 60 to 120 seconds from now. Null without
 * a media store: the caller leaves that photo out.
 */
export function stableWallUrl(
  storage: ObjectStore | undefined,
  key: string,
  now: () => number = Date.now,
): Readonly<{ url: string; expiresAt: Date }> | null {
  if (storage === undefined) return null;
  const at = new Date(Math.floor(now() / MINUTE_MS) * MINUTE_MS);
  return storage.signGet(key, WALL_URL_SECONDS, at);
}
