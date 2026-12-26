import { IMAGE_SIZES, type ImageSize } from "@questify/shared";
import type { ObjectStore, StoredBlob } from "#src/storage/client";

/**
 * The copies of a picture: a JPEG at most so many pixels wide beside each banner, picture and map a team uploads and each
 * photo a player answers a quest with, and for a banner a medium one too (images.ts). A copy's key is the picture's own with
 * the size after the kind (`…/banner/ID.jpg`, `…/bannersmall/ID.jpg`, `…/bannermedium/ID.jpg`), so no row of the main
 * database names it: it is written, copied and deleted with its picture. A picture no wider than a copy has none of that
 * size, and neither has one from before until a daily run has made it (copies.ts): every reader then gives the picture.
 */
export const COPIES: Readonly<
  Record<ImageSize, Readonly<{ width: number; kinds: readonly string[] }>>
> = {
  small: { width: 400, kinds: ["banner", "picture", "map", "submission"] },
  medium: { width: 1080, kinds: ["banner"] },
};

/** A stored JPEG's key: its event, its kind and its file. */
const KEY = /^(o\/[^/]+\/e\/[^/]+\/)([^/]+)(\/[^/]+\.jpg)$/;
const kindOf = (key: string): string => KEY.exec(key)?.[2] ?? "";
const underKind = (key: string, kind: string): string => key.replace(KEY, `$1${kind}$3`);

/** A copy's own kind (`bannersmall`) and the picture's (`banner`). */
const PICTURE_KIND = new Map(
  IMAGE_SIZES.flatMap((size) => COPIES[size].kinds.map((kind) => [`${kind}${size}`, kind])),
);

/** The sizes a picture of this kind is copied in: none for a logo, an icon or a help request's photo. */
export const sizesOf = (kind: string): ImageSize[] =>
  IMAGE_SIZES.filter((size) => COPIES[size].kinds.includes(kind));

/** Where a picture's copy of a size is; undefined for a key that never has one. */
export const copyKeyOf = (key: string, size: ImageSize): string | undefined => {
  const kind = kindOf(key);
  return COPIES[size].kinds.includes(kind) ? underKind(key, `${kind}${size}`) : undefined;
};

/** Every copy a picture may have beside it: the size and its key. */
export const copyKeysOf = (key: string): Array<readonly [ImageSize, string]> =>
  sizesOf(kindOf(key)).map((size) => [size, underKind(key, `${kindOf(key)}${size}`)]);

/** The key the main database knows a stored picture by: a copy goes by its picture's, any other key by itself. */
export const rowKeyOf = (key: string): string => {
  const kind = PICTURE_KIND.get(kindOf(key));
  return kind === undefined ? key : underKind(key, kind);
};

/** The keys with the copies of each picture among them, each once: what goes when they go. */
export const withCopies = (keys: readonly string[]): string[] => [
  ...new Set(keys.flatMap((key) => [key, ...copyKeysOf(key).map(([, copy]) => copy)])),
];

/** The size a request names: undefined for none, null for one that is not on the fixed list. */
export function sizeOf(query: unknown): ImageSize | undefined | null {
  const size = (query as Readonly<Record<string, unknown>> | undefined)?.["size"];
  return size === undefined ? undefined : (IMAGE_SIZES.find((known) => known === size) ?? null);
}

/** The key to read for a size: the copy's where the picture can have one, else the picture's own. */
export const keyInSize = (key: string, size: ImageSize | undefined): string =>
  size === undefined ? key : (copyKeyOf(key, size) ?? key);

/** The bytes at a key; the picture itself where its copy was never made. */
export async function readPicture(
  storage: ObjectStore,
  key: string,
): Promise<StoredBlob | undefined> {
  const found = await storage.get(key);
  const picture = rowKeyOf(key);
  return found !== undefined || picture === key ? found : storage.get(picture);
}
