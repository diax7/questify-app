import sharp from "sharp";
import { SMALL_WIDTH } from "#src/storage/small";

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

export type Reencoded = Readonly<{
  body: Buffer;
  width: number;
  height: number;
  /** The small copy (small.ts), where one is made: for a picture wider than one. */
  small?: Buffer;
}>;

/**
 * The stored form of a player's photo: turned upright from its EXIF orientation, at most 2,048 px on its long side, on
 * white where it was transparent, as a JPEG at quality 82 with no metadata (sharp writes none unless asked, so EXIF, GPS
 * and any profile go), with a small copy when asked. A decode past 32 MP, a truncated file or a lying header is
 * `photo_unreadable`.
 */
export function reencode(
  upload: Buffer,
  { small = false, gate = processGate }: Readonly<{ small?: boolean; gate?: ImageGate }> = {},
): Promise<Reencoded> {
  return encodeAs(upload, { side: PHOTO_SIDE_MAX, png: false, small }, gate);
}

/** The kinds of organizer image (ADR-829 (1)), the same list as migration 0194's CHECK. */
export const IMAGE_PURPOSES = ["logo", "icon", "banner", "picture", "map"] as const;
export type ImagePurpose = (typeof IMAGE_PURPOSES)[number];

type Shape = Readonly<{ side: number; png: boolean; small: boolean }>;

/**
 * Each kind's stored form: logos and icons as PNG (transparency kept), the rest as JPEG with a small copy beside it, each at
 * most its long side.
 */
export const IMAGE_SHAPES: Readonly<Record<ImagePurpose, Shape>> = {
  logo: { side: 512, png: true, small: false },
  icon: { side: 512, png: true, small: false },
  banner: { side: 2048, png: false, small: true },
  picture: { side: 1600, png: false, small: true },
  map: { side: 2048, png: false, small: true },
};

/**
 * The stored form of an organizer image of `purpose`: the same sniff, gate, 32 MP limit, `rotate()` and metadata strip as
 * a photo, then a PNG with its alpha for a logo or an icon, or a JPEG on white for the rest.
 */
export function reencodeFor(
  purpose: ImagePurpose,
  upload: Buffer,
  gate: ImageGate = processGate,
): Promise<Reencoded> {
  return encodeAs(upload, IMAGE_SHAPES[purpose], gate);
}

/** The small copy, made from the stored JPEG and not from the upload, so it costs one small decode more and carries nothing else. */
const smallCopyOf = (stored: Buffer): Promise<Buffer> =>
  sharp(stored).resize(SMALL_WIDTH).jpeg({ quality: JPEG_QUALITY }).toBuffer();

async function encodeAs(upload: Buffer, shape: Shape, gate: ImageGate): Promise<Reencoded> {
  if (sniff(upload) === undefined) throw new ImageError("photo_type");
  return gate.run(async () => {
    try {
      const sized = sharp(upload, {
        limitInputPixels: PIXELS_MAX,
        failOn: "error",
        sequentialRead: true,
      })
        .rotate()
        .resize(shape.side, shape.side, { fit: "inside", withoutEnlargement: true });
      const encoded = shape.png
        ? sized.png({ compressionLevel: 9 })
        : sized.flatten({ background: "#ffffff" }).jpeg({ quality: JPEG_QUALITY });
      const { data, info } = await encoded.toBuffer({ resolveWithObject: true });
      const image = { body: data, width: info.width, height: info.height };
      return shape.small && info.width > SMALL_WIDTH
        ? { ...image, small: await smallCopyOf(data) }
        : image;
    } catch {
      throw new ImageError("photo_unreadable");
    }
  });
}
