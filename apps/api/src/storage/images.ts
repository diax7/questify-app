import type { ImageSize } from "@questify/shared";
import sharp, { type Sharp } from "sharp";
import { COPIES, sizesOf } from "#src/storage/small";

/** Uploads up to 8 MiB (Q-150), checked by the route's body limit before anything here runs. */
export const PHOTO_BYTES_MAX = 8 * 1024 * 1024;
/** The long side of a stored photo (Q-150). */
export const PHOTO_SIDE_MAX = 2048;
const JPEG_QUALITY = 82;
/**
 * The most pixels a photo may decode to: 32 MP (about 130 MB of pixels) until the API container's memory is measured
 * (plan section 10, item 12); a phone's 12 to 48 MP camera at quality 0.8 stays under it once the app downsizes.
 */
export const PIXELS_MAX = 32_000_000;
const RUNNING = 1;
const WAITING = 4;

sharp.concurrency(1);
sharp.cache(false);

export type ImageFormat = "jpeg" | "png" | "webp";

/** Why an upload is refused: not a JPEG, PNG or WebP by its bytes (415), not decodable (422), or no room (503). */
export class ImageError extends Error {
  readonly kind: "photo_type" | "photo_unreadable" | "busy";

  constructor(kind: ImageError["kind"]) {
    super(`image refused: ${kind}`);
    this.name = "ImageError";
    this.kind = kind;
  }
}

const startsWith = (body: Buffer, bytes: readonly number[], at = 0) =>
  body.length >= at + bytes.length && bytes.every((byte, i) => body[at + i] === byte);

/** The format the bytes are, by their magic numbers; never by the name or the declared type. HEIC is not one. */
export function sniff(body: Buffer): ImageFormat | undefined {
  if (startsWith(body, [0xff, 0xd8, 0xff])) return "jpeg";
  if (startsWith(body, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png";
  if (startsWith(body, [0x52, 0x49, 0x46, 0x46]) && startsWith(body, [0x57, 0x45, 0x42, 0x50], 8))
    return "webp";
  return undefined;
}

/** One image at a time in the process, at most four waiting: an upload past that is answered busy at once. */
export type ImageGate = Readonly<{ run: <T>(work: () => Promise<T>) => Promise<T> }>;

export function createImageGate(running = RUNNING, waiting = WAITING): ImageGate {
  let active = 0;
  const queue: (() => void)[] = [];
  const release = () => {
    active -= 1;
    queue.shift()?.();
  };
  return {
    run: async <T>(work: () => Promise<T>): Promise<T> => {
      if (active >= running) {
        if (queue.length >= waiting) throw new ImageError("busy");
        await new Promise<void>((resolve) => queue.push(resolve));
      }
      active += 1;
      try {
        return await work();
      } finally {
        release();
      }
    },
  };
}

const processGate = createImageGate();

/** A picture's copies by size (small.ts), each only where the picture is wider than it. */
export type Copies = Readonly<Partial<Record<ImageSize, Buffer>>>;

export type Reencoded = Readonly<{ body: Buffer; width: number; height: number; copies: Copies }>;

/**
 * The stored form of a player's photo: turned upright from its EXIF orientation, at most 2,048 px on its long side, on
 * white where it was transparent, as a JPEG at quality 82 with no metadata (sharp writes none unless asked, so EXIF, GPS
 * and any profile go), with a copy in each of `sizes`. A decode past 32 MP, a truncated file or a lying header is
 * `photo_unreadable`.
 */
export function reencode(
  upload: Buffer,
  {
    sizes = [],
    gate = processGate,
  }: Readonly<{ sizes?: readonly ImageSize[]; gate?: ImageGate }> = {},
): Promise<Reencoded> {
  return encodeAs(upload, { side: PHOTO_SIDE_MAX, png: false }, sizes, gate);
}

/** The kinds of organizer image (ADR-829 (1)), the same list as migration 0194's CHECK. */
export const IMAGE_PURPOSES = ["logo", "icon", "banner", "picture", "map"] as const;
export type ImagePurpose = (typeof IMAGE_PURPOSES)[number];

type Shape = Readonly<{ side: number; png: boolean; cut?: boolean }>;

/**
 * Each kind's stored form: logos and icons as PNG (transparency kept), the rest as JPEG, each at most its long side. The
 * empty edges of a logo are `cut` off: it stands on a plate that has air of its own, and with more it would only be small.
 */
export const IMAGE_SHAPES: Readonly<Record<ImagePurpose, Shape>> = {
  logo: { side: 512, png: true, cut: true },
  icon: { side: 512, png: true },
  banner: { side: 2048, png: false },
  picture: { side: 1600, png: false },
  map: { side: 2048, png: false },
};

/**
 * The stored form of an organizer image of `purpose`: the same sniff, gate, 32 MP limit, `rotate()` and metadata strip as
 * a photo, then a PNG with its alpha for a logo or an icon, or a JPEG on white with its kind's copies for the rest.
 */
export function reencodeFor(
  purpose: ImagePurpose,
  upload: Buffer,
  gate: ImageGate = processGate,
): Promise<Reencoded> {
  return encodeAs(upload, IMAGE_SHAPES[purpose], sizesOf(purpose), gate);
}

/** The copies, made from the stored JPEG and not from the upload: each costs one small decode more and carries nothing else. */
async function copiesOf(
  stored: Buffer,
  width: number,
  sizes: readonly ImageSize[],
): Promise<Copies> {
  const copies: Partial<Record<ImageSize, Buffer>> = {};
  for (const size of sizes) {
    const wide = COPIES[size].width;
    if (width > wide) {
      copies[size] = await sharp(stored).resize(wide).jpeg({ quality: JPEG_QUALITY }).toBuffer();
    }
  }
  return copies;
}

/** The copies of a picture stored before (copies.ts), through the same gate; bytes that are no picture are `photo_unreadable`. */
export function copyStored(
  stored: Buffer,
  sizes: readonly ImageSize[],
  gate: ImageGate = processGate,
): Promise<Copies> {
  return gate.run(async () => {
    try {
      const { width } = await sharp(stored).metadata();
      return await copiesOf(stored, width, sizes);
    } catch {
      throw new ImageError("photo_unreadable");
    }
  });
}

/** How far a pixel may be from its neighbours in the empty edge, in each colour and in how see-through it is (0 to 255). */
const EMPTY = 10;
/** The air a mark on white keeps, as a share of the picture's shorter side: its white box is seen on a cream plate. */
const AIR = 0.02;

/**
 * The picture without its empty edges: those like its first pixel, where that is see-through or white. A ground of any
 * other colour is part of the mark, and a picture with nothing on it, or too small to have edges, stays as it is. The
 * edge is looked for as in a drawing (`lineArt`), so that a thin line or a small dot at the side belongs to the mark.
 */
async function withoutEdges(image: Sharp): Promise<Sharp> {
  const { width, height } = await image.metadata();
  if (Math.min(width, height) < 3) return image;
  const first = image.clone().extract({ left: 0, top: 0, width: 1, height: 1 });
  const [red = 0, green = 0, blue = 0, alpha = 0] = await first
    .toColourspace("srgb")
    .ensureAlpha()
    .raw()
    .toBuffer();
  const edge = { threshold: EMPTY, lineArt: true };
  if (alpha <= EMPTY) return image.trim(edge);
  if (Math.min(red, green, blue) < 255 - EMPTY) return image;
  return image.trim({ ...edge, margin: Math.round(Math.min(width, height) * AIR) });
}

async function encodeAs(
  upload: Buffer,
  shape: Shape,
  sizes: readonly ImageSize[],
  gate: ImageGate,
): Promise<Reencoded> {
  if (sniff(upload) === undefined) throw new ImageError("photo_type");
  return gate.run(async () => {
    try {
      const upright = sharp(upload, {
        limitInputPixels: PIXELS_MAX,
        failOn: "error",
        sequentialRead: true,
      }).rotate();
      const sized = (shape.cut === true ? await withoutEdges(upright) : upright).resize(
        shape.side,
        shape.side,
        { fit: "inside", withoutEnlargement: true },
      );
      const encoded = shape.png
        ? sized.png({ compressionLevel: 9 })
        : sized.flatten({ background: "#ffffff" }).jpeg({ quality: JPEG_QUALITY });
      const { data, info } = await encoded.toBuffer({ resolveWithObject: true });
      const copies = await copiesOf(data, info.width, sizes);
      return { body: data, width: info.width, height: info.height, copies };
    } catch {
      throw new ImageError("photo_unreadable");
    }
  });
}
