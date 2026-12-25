import sharp, { type Sharp } from "sharp";
import { describe, expect, it } from "vitest";
import {
  createImageGate,
  ImageError,
  reencode,
  reencodeFor,
  sniff,
  type ImagePurpose,
} from "#src/storage/images";

const solid = (width: number, height: number, channels: 3 | 4 = 3) =>
  sharp({
    create: {
      width,
      height,
      channels,
      background: channels === 4 ? { r: 0, g: 0, b: 0, alpha: 0 } : { r: 200, g: 30, b: 30 },
    },
  });

const refusedAs = async (work: Promise<unknown>) =>
  work.then(
    () => "none",
    (error: unknown) => (error instanceof ImageError ? error.kind : String(error)),
  );

/** The re-encoder (T-301b, Q-150, Q-151): what is stored is an upright JPEG, at most 2,048 px, with no metadata. */
describe("reencode", () => {
  it("drops EXIF and GPS from a JPEG", async () => {
    const tagged = await solid(64, 48)
      .withExif({
        IFD0: { Make: "QuestifyCam", Copyright: "Sara" },
        IFD3: { GPSLatitudeRef: "N", GPSLatitude: "24/1 42/1 0/1" },
      })
      .jpeg()
      .toBuffer();
    expect((await sharp(tagged).metadata()).exif).toBeDefined();
    const out = await reencode(tagged);
    const meta = await sharp(out.body).metadata();
    expect(meta.format).toBe("jpeg");
    expect(meta.exif).toBeUndefined();
    expect(meta.icc).toBeUndefined();
    expect(out.body.includes(Buffer.from("QuestifyCam"))).toBe(false);
    expect(out.body.includes(Buffer.from("Sara"))).toBe(false);
  });

  it("turns a photo upright from its orientation tag (6: rotated 90 degrees)", async () => {
    const sideways = await solid(200, 100).jpeg().withMetadata({ orientation: 6 }).toBuffer();
    const out = await reencode(sideways);
    expect([out.width, out.height]).toEqual([100, 200]);
    expect((await sharp(out.body).metadata()).orientation).toBeUndefined();
  });

  it("brings 8,000 px down to 2,048 on the long side and never enlarges", async () => {
    const big = await solid(8000, 3000).jpeg({ quality: 50 }).toBuffer();
    expect(await reencode(big)).toMatchObject({ width: 2048, height: 768 });
    const small = await solid(300, 200).png().toBuffer();
    expect(await reencode(small)).toMatchObject({ width: 300, height: 200 });
  });

  it("flattens a transparent PNG and a WebP on white", async () => {
    const clear = await solid(20, 20, 4).png().toBuffer();
    const out = await reencode(clear);
    const { data } = await sharp(out.body).raw().toBuffer({ resolveWithObject: true });
    expect([...data.subarray(0, 3)].every((value) => value > 245)).toBe(true);
    expect((await sharp(out.body).metadata()).hasAlpha).toBe(false);
    const webp = await solid(30, 10).webp().toBuffer();
    expect(await reencode(webp)).toMatchObject({ width: 30, height: 10 });
  });

  it("refuses HEIC and other files by their bytes, whatever they are called (415)", async () => {
    const heic = Buffer.concat([
      Buffer.from([0, 0, 0, 0x18]),
      Buffer.from("ftypheic"),
      Buffer.alloc(32),
    ]);
    expect(sniff(heic)).toBeUndefined();
    expect(await refusedAs(reencode(heic))).toBe("photo_type");
    const zip = Buffer.concat([Buffer.from("PK\x03\x04"), Buffer.alloc(64)]);
    expect(await refusedAs(reencode(zip))).toBe("photo_type");
    expect(
      await refusedAs(reencode(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>"))),
    ).toBe("photo_type");
  });

  it("refuses a decompression bomb past 32 MP and a truncated file (422)", async () => {
    const bomb = await solid(8000, 4001).png({ compressionLevel: 9 }).toBuffer();
    expect(await refusedAs(reencode(bomb))).toBe("photo_unreadable");
    const real = await solid(400, 400).jpeg().toBuffer();
    expect(await refusedAs(reencode(real.subarray(0, 200)))).toBe("photo_unreadable");
  });

  it("runs one image at a time with four waiting, and answers busy beyond that", async () => {
    const gate = createImageGate();
    const first: { release?: () => void } = {};
    const held = new Promise<void>((resolve) => {
      first.release = resolve;
    });
    const release = () => first.release?.();
    const order: number[] = [];
    const jobs = [0, 1, 2, 3, 4].map((n) =>
      gate.run(async () => {
        order.push(n);
        if (n === 0) await held;
      }),
    );
    expect(await refusedAs(gate.run(async () => undefined))).toBe("busy");
    release();
    await Promise.all(jobs);
    expect(order).toEqual([0, 1, 2, 3, 4]);
    expect(await refusedAs(gate.run(async () => undefined))).toBe("none");
  });
});

const ink = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 4, background: "#123456" } })
    .png()
    .toBuffer();

const logoSize = async (image: Sharp) => {
  const { width, height } = await reencodeFor("logo", await image.png().toBuffer());
  return [width, height];
};

/** Organizer images (ADR-829 (1)): each kind's format and long side, with the same strip as a photo. */
describe("reencodeFor", () => {
  it("keeps a logo's transparency as a PNG of at most 512 px", async () => {
    const clear = await solid(1200, 600, 4).png().toBuffer();
    const stored = await reencodeFor("logo", clear);
    const meta = await sharp(stored.body).metadata();
    expect(sniff(stored.body)).toBe("png");
    expect(meta.hasAlpha).toBe(true);
    expect([stored.width, stored.height]).toEqual([512, 256]);
    const { data } = await sharp(stored.body).raw().toBuffer({ resolveWithObject: true });
    expect(data[3]).toBe(0);
  });

  it("cuts the empty edges off a logo, see-through or white, before it is sized", async () => {
    const mark = await solid(400, 200).png().toBuffer();
    const on = (background: string | { r: number; g: number; b: number; alpha: number }) =>
      sharp({ create: { width: 1000, height: 1600, channels: 4, background } }).composite([
        { input: mark, left: 500, top: 100 },
      ]);
    const clear = await on({ r: 0, g: 0, b: 0, alpha: 0 }).png().toBuffer();
    const cut = await reencodeFor("logo", clear);
    expect([cut.width, cut.height]).toEqual([400, 200]);
    const white = await reencodeFor("logo", await on("#ffffff").jpeg({ quality: 95 }).toBuffer());
    // On white it keeps a little air, 2 % of the picture, so the mark does not touch the edge of its white box; and a JPEG's
    // edge is soft: some pixels more may stand.
    expect(white.width).toBeGreaterThanOrEqual(440);
    expect(white.width).toBeLessThan(450);
    expect(white.height).toBeGreaterThanOrEqual(240);
    expect(white.height).toBeLessThan(250);
    // An icon keeps its air: it is drawn for its square.
    expect((await reencodeFor("icon", clear)).height).toBe(512);
  });

  it("keeps the thinnest line of a logo: a line under it, a frame, the dot of a letter", async () => {
    // A word, a line of one pixel under it and a dot of two pixels over it.
    const marks = [
      { input: await ink(134, 40), left: 200, top: 150 },
      { input: await ink(280, 1), left: 130, top: 240 },
      { input: await ink(2, 2), left: 260, top: 140 },
    ];
    const on = (background: string) =>
      sharp({ create: { width: 600, height: 400, channels: 4, background } }).composite(marks);
    expect(await logoSize(on("#00000000"))).toEqual([280, 101]);
    // On white with its 2 % of air on each side.
    expect(await logoSize(on("#ffffff"))).toEqual([296, 117]);
  });

  it("leaves a logo's own ground alone, and one that is nothing but empty", async () => {
    const sign = await sharp({ create: { width: 90, height: 40, channels: 3, background: "#fff" } })
      .png()
      .toBuffer();
    expect(await logoSize(solid(300, 200).composite([{ input: sign }]))).toEqual([300, 200]);
    expect(await logoSize(solid(300, 200, 4))).toEqual([300, 200]);
    expect(await logoSize(solid(1, 1, 4))).toEqual([1, 1]);
  });

  it("stores an icon from a JPEG as a PNG and drops its EXIF", async () => {
    const tagged = await solid(64, 64)
      .withExif({ IFD0: { Make: "QuestifyCam" } })
      .jpeg()
      .toBuffer();
    const stored = await reencodeFor("icon", tagged);
    const meta = await sharp(stored.body).metadata();
    expect(meta.format).toBe("png");
    expect(meta.exif).toBeUndefined();
  });

  it("stores a picture as a JPEG of at most 1,600 px and a banner or map at most 2,048 px", async () => {
    const big = await solid(3000, 1500).png().toBuffer();
    const picture = await reencodeFor("picture", big);
    expect(sniff(picture.body)).toBe("jpeg");
    expect([picture.width, picture.height]).toEqual([1600, 800]);
    expect((await reencodeFor("banner", big)).width).toBe(2048);
    expect((await reencodeFor("map", big)).width).toBe(2048);
  });

  it("makes a small copy, 400 px wide, of a banner, a picture and a map, a medium one, 1,080 px wide, of a banner, and none of a logo", async () => {
    const wide = await solid(3000, 1500)
      .withExif({ IFD0: { Make: "QuestifyCam" } })
      .jpeg()
      .toBuffer();
    const copiesOf = async (purpose: ImagePurpose) => {
      const { copies } = await reencodeFor(purpose, wide);
      const made = Object.entries(copies).map(async ([size, copy]) => {
        const { format, width, height, exif } = await sharp(copy).metadata();
        return [size, format, width, height, exif];
      });
      return Promise.all(made);
    };
    const small = ["small", "jpeg", 400, 200, undefined];
    expect(await copiesOf("banner")).toEqual([small, ["medium", "jpeg", 1080, 540, undefined]]);
    expect(await copiesOf("picture")).toEqual([small]);
    expect(await copiesOf("map")).toEqual([small]);
    expect([await copiesOf("logo"), await copiesOf("icon")]).toEqual([[], []]);
  });

  it("makes a copy of a player's photo only when asked, upright and without the place it was taken at", async () => {
    const sideways = await solid(1200, 600)
      .withExif({ IFD3: { GPSLatitudeRef: "N", GPSLatitude: "24/1 42/1 0/1" } })
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer();
    expect((await sharp(sideways).metadata()).exif).toBeDefined();
    const { width, height, copies } = await reencode(sideways, { sizes: ["small"] });
    const meta = await sharp(copies.small).metadata();
    expect([width, height]).toEqual([600, 1200]);
    expect([meta.format, meta.width, meta.height]).toEqual(["jpeg", 400, 800]);
    expect([meta.exif, meta.orientation]).toEqual([undefined, undefined]);
    expect((await reencode(sideways)).copies).toEqual({});
  });

  it("makes no copy of a picture that is no wider than it", async () => {
    const sizes = [];
    for (const width of [400, 401, 1080, 1081]) {
      const { copies } = await reencodeFor("banner", await solid(width, 300).jpeg().toBuffer());
      sizes.push([width, ...Object.keys(copies)]);
    }
    expect(sizes).toEqual([[400], [401, "small"], [1080, "small"], [1081, "small", "medium"]]);
  });

  it("refuses what is not an image before any work", async () => {
    expect(await refusedAs(reencodeFor("logo", Buffer.from("GIF89a")))).toBe("photo_type");
  });
});
