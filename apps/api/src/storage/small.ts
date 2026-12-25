import { IMAGE_SIZES, type ImageSize } from "@questify/shared";
import type { ObjectStore, StoredBlob } from "#src/storage/client";

/**
 * The small copy of a picture: a JPEG at most SMALL_WIDTH pixels wide beside each banner, picture and map a team uploads
 * and each photo a player answers a quest with (images.ts). Its key is the picture's own with `small` after the kind
 * (`…/banner/ID.jpg`, `…/bannersmall/ID.jpg`), so no row of the main database names it: it is written, copied and
 * deleted with its picture. A picture from before has none, and neither has one that is small itself: every reader then
 * gives the picture.
 */
export const SMALL_WIDTH = 400;

const WITH_COPY = "banner|picture|map|submission";
const PICTURE = new RegExp(`^(o/[^/]+/e/[^/]+/(?:${WITH_COPY}))(/[^/]+\\.jpg)$`);
const SMALL = new RegExp(`^(o/[^/]+/e/[^/]+/(?:${WITH_COPY}))small(/[^/]+\\.jpg)$`);

/** Where a picture's small copy is; undefined for a key that never has one (a logo, an icon, a help request's photo). */
export const smallKeyOf = (key: string): string | undefined =>
  PICTURE.test(key) ? key.replace(PICTURE, "$1small$2") : undefined;

/** The key the main database knows a stored picture by: a small copy goes by its picture's, any other key by itself. */
export const rowKeyOf = (key: string): string => key.replace(SMALL, "$1$2");

/** The keys with the small copy of each picture among them, each once: what goes when they go. */
export const withSmallCopies = (keys: readonly string[]): string[] => [
  ...new Set(keys.flatMap((key) => [key, smallKeyOf(key) ?? key])),
];

/** The size a request names: undefined for none, null for one that is not on the fixed list. */
export function sizeOf(query: unknown): ImageSize | undefined | null {
  const size = (query as Readonly<Record<string, unknown>> | undefined)?.["size"];
  return size === undefined ? undefined : (IMAGE_SIZES.find((known) => known === size) ?? null);
}

/** The key to read for a size: the small copy's where the picture can have one, else the picture's own. */
export const keyInSize = (key: string, size: ImageSize | undefined): string =>
  size === undefined ? key : (smallKeyOf(key) ?? key);

/** The bytes at a key; the picture itself where its small copy was never made. */
export async function readPicture(
  storage: ObjectStore,
  key: string,
): Promise<StoredBlob | undefined> {
  const found = await storage.get(key);
  const picture = rowKeyOf(key);
  return found !== undefined || picture === key ? found : storage.get(picture);
}
