import sharp from "sharp";
import { beforeAll, describe, expect, it } from "vitest";
import { StorageError, type ObjectStore, type StoredBlob } from "#src/storage/client";
import { COPIES_RUN_MS, makeCopies, type CopiesDeps } from "#src/storage/copies";
import { ImageError, type ImageGate } from "#src/storage/images";
import { RECONCILE_AGE_MS } from "#src/storage/reconcile";
import { fakePool, pgError } from "#test/support/fake-pool";

const NOW = 1_800_000_000_000;
const at = (kind: string, name: string, event = "one") =>
  `o/a/e/${event}/${kind}/${name}.${kind === "logo" ? "png" : "jpg"}`;
const wide = (width: number) =>
  sharp({ create: { width, height: 300, channels: 3, background: "#2a6" } })
    .jpeg()
    .toBuffer();

/** A media store of made-up keys, all older than an hour; it keeps what is written and remembers what it was asked. */
function mediaOf(held: ReadonlyArray<readonly [string, Buffer]>) {
  const bytes = new Map(held);
  const seen = { pages: [] as Array<string | null>, before: 0, read: [] as string[] };
  const put: string[] = [];
  const deleted: string[][] = [];
  const store = {
    keysPage: async (after: string | null, olderThan: Date, n: number) => {
      seen.pages.push(after);
      seen.before = olderThan.getTime();
      const keys = [...bytes.keys()].toSorted();
      return keys.filter((key) => after === null || key > after).slice(0, n);
    },
    get: async (key: string) => {
      seen.read.push(key);
      const body = bytes.get(key);
      return body === undefined ? undefined : ({ body } as StoredBlob);
    },
    put: async (key: string, body: Buffer) => {
      put.push(key);
      bytes.set(key, body);
    },
    deleteMany: async (keys: readonly string[]) => {
      deleted.push([...keys]);
      return keys.filter((key) => bytes.delete(key)).length;
    },
  } as unknown as ObjectStore;
  const widthOf = async (key: string) => (await sharp(bytes.get(key)).metadata()).width;
  return { store, bytes, seen, put, deleted, widthOf };
}

/** The main database, which names every picture but `gone`. */
const naming = (gone: readonly string[] = []) =>
  fakePool((_sql, values) => ({
    rows: (values[0] as string[]).map((key) => ({ key, known: !gone.includes(key) })),
  })).pool;

const run = (media: ReturnType<typeof mediaOf>, more: Partial<CopiesDeps> = {}) =>
  makeCopies({ pool: naming(), store: media.store, now: () => NOW, ...more });

/** The daily run that gives stored pictures from before the copies they lack (small.ts). */
describe("the copies of pictures from before", () => {
  let large: Buffer;
  let small: Buffer;
  beforeAll(async () => {
    [large, small] = await Promise.all([wide(1400), wide(400)]);
  });

  it("are made in each size a picture lacks, and a second run finds nothing left to read", async () => {
    const media = mediaOf([
      [at("banner", "none"), large],
      [at("banner", "one"), large],
      [at("bannersmall", "one"), small],
      [at("logo", "l"), small],
      [at("map", "m"), large],
      [at("picture", "p", "two"), large],
      [at("submission", "s", "two"), large],
      [at("submissionsmall", "s", "two"), small],
      [at("ticket", "t", "two"), large],
    ]);
    expect(await run(media)).toEqual({ made: 4, unreadable: 0, left: false });
    const made = [
      at("bannersmall", "none"),
      at("bannermedium", "none"),
      at("bannermedium", "one"),
      at("mapsmall", "m"),
      at("picturesmall", "p", "two"),
    ];
    expect(media.put).toEqual(made);
    expect(await Promise.all(made.map(media.widthOf))).toEqual([400, 1080, 1080, 400, 400]);
    expect(media.seen.read).toEqual([
      at("banner", "none"),
      at("banner", "one"),
      at("map", "m"),
      at("picture", "p", "two"),
    ]);
    expect(media.seen.before).toBe(NOW - RECONCILE_AGE_MS);
    media.seen.read.length = 0;
    expect(await run(media)).toEqual({ made: 0, unreadable: 0, left: false });
    expect([media.seen.read, media.put.length]).toEqual([[], 5]);
  });

  it("are not made of a picture that is no wider, which is no fault", async () => {
    const media = mediaOf([
      [at("banner", "a"), await wide(1080)],
      [at("bannersmall", "a"), small],
      [at("picture", "b"), small],
      [at("picture", "c"), large],
    ]);
    expect(await run(media)).toEqual({ made: 1, unreadable: 0, left: false });
    expect(media.put).toEqual([at("picturesmall", "c")]);
  });

  it("pass over a picture that cannot be read, which stays as it is and is counted", async () => {
    const broken = Buffer.from("no picture");
    const media = mediaOf([
      [at("picture", "a"), broken],
      [at("picture", "b"), large.subarray(0, 300)],
      [at("picture", "c"), large],
    ]);
    expect(await run(media)).toEqual({ made: 1, unreadable: 2, left: false });
    expect(media.put).toEqual([at("picturesmall", "c")]);
    expect([media.bytes.get(at("picture", "a")), media.deleted]).toEqual([broken, []]);
  });

  it("are made for a minute a day; the next day goes on with the rest", async () => {
    const names = ["a", "b", "c", "d", "e"];
    const media = mediaOf(names.map((name) => [at("picture", name), large]));
    // Each look at the clock is a third of a minute later than the one before: two pictures fit into a run.
    let clock = NOW;
    const now = () => (clock += COPIES_RUN_MS / 3);
    expect(await run(media, { now })).toEqual({ made: 2, unreadable: 0, left: true });
    expect(await run(media, { now })).toEqual({ made: 2, unreadable: 0, left: true });
    expect(await run(media, { now })).toEqual({ made: 1, unreadable: 0, left: false });
    expect(media.put).toEqual(names.map((name) => at("picturesmall", name)));
  });

  it("wait for another day when the server stops, or when uploads are waiting for their turn", async () => {
    const media = mediaOf(["a", "b"].map((name) => [at("picture", name), large]));
    expect(await run(media, { halted: () => media.put.length > 0 })).toEqual({
      made: 1,
      unreadable: 0,
      left: true,
    });
    const full: ImageGate = { run: () => Promise.reject(new ImageError("busy")) };
    expect(await run(media, { gate: full })).toEqual({ made: 0, unreadable: 0, left: true });
    expect(media.put).toEqual([at("picturesmall", "a")]);
  });

  it("go again at once when their picture was deleted meanwhile, or when nobody can say", async () => {
    const [gone, kept] = [at("banner", "gone"), at("banner", "kept")];
    const media = mediaOf([gone, kept].map((key) => [key, large]));
    expect(await run(media, { pool: naming([gone]) })).toMatchObject({ made: 1, left: false });
    const taken = [at("bannersmall", "gone"), at("bannermedium", "gone")];
    expect(media.deleted).toEqual([taken]);
    expect([...media.bytes.keys()].filter((key) => key.includes("kept"))).toHaveLength(3);
    const down = fakePool(() => {
      throw pgError({ code: "57P01" });
    });
    await expect(run(media, { pool: down.pool })).rejects.toMatchObject({
      code: "keys_known_failed",
    });
    expect(media.deleted).toEqual([taken, taken]);
    // The second copy cannot be written: the first goes too, and the next day makes both.
    const failing: ObjectStore = {
      ...media.store,
      put: async (key, body) => {
        if (key.includes("medium")) throw new StorageError("put", "timeout");
        await media.store.put(key, body);
      },
    };
    await expect(run(media, { store: failing })).rejects.toMatchObject({ code: "timeout" });
    expect(media.deleted).toEqual([taken, taken, taken]);
    expect(media.bytes.has(at("bannersmall", "gone"))).toBe(false);
    // Bytes that went between the page and the read are no fault either.
    const store: ObjectStore = { ...media.store, get: async () => undefined };
    expect(await run(media, { store })).toEqual({ made: 0, unreadable: 0, left: false });
  });

  it("are found missing over the pages: a photo's copy stands many pages after it", async () => {
    const photos = Array.from({ length: 700 }, (_, n) => String(n).padStart(4, "0"));
    const media = mediaOf([
      ...photos.map((name) => [at("submission", name), large] as const),
      ...photos.slice(1).map((name) => [at("submissionsmall", name), small] as const),
      [at("banner", "b", "two"), large],
    ]);
    expect(await run(media)).toEqual({ made: 2, unreadable: 0, left: false });
    expect(media.seen.read).toEqual([at("submission", "0000"), at("banner", "b", "two")]);
    expect(media.seen.pages.length).toBeGreaterThan(2);
  });
});
