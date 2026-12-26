import { describe, expect, it, vi } from "vitest";
import { copyPictures, type CopyPicturesDeps } from "#src/events/copy-pictures";
import type { EventRecord } from "#src/events/store";
import { StorageError, type ObjectStore, type StoredBlob } from "#src/storage/client";
import { fakePool, pgError, type FakeAnswer } from "#test/support/fake-pool";

const SOURCE = "0b6d7f0e-5d5a-4c1e-9a57-1f1f3a0f0a01";
const TARGET = "0b6d7f0e-5d5a-4c1e-9a57-1f1f3a0f0a02";
const TEAM = {
  staffUserId: "0b6d7f0e-5d5a-4c1e-9a57-1f1f3a0f0a03",
  organizerId: "0b6d7f0e-5d5a-4c1e-9a57-1f1f3a0f0a04",
};
const MADE = { id: TARGET, name: { ar: null, en: "Copy" } } as unknown as EventRecord;

const slot = (n: number) => ({
  image: `image-${n}`,
  source_key: `from-${n}`,
  target_key: `to-${n}`,
});

const at = (event: string, kind: string, n: number) => `o/a/e/${event}/${kind}/${n}.jpg`;

/** The bytes a fake store holds for a key: its own name, so a copy is recognised. */
const blobOf = (key: string): StoredBlob => ({
  contentType: "image/jpeg",
  bytes: key.length,
  sha256: Buffer.alloc(32),
  body: Buffer.from(key),
});

/** A store that answers every key; `put` keeps what was written where. */
function fakeStore(parts: Partial<Pick<ObjectStore, "get" | "put">> = {}) {
  const written = new Map<string, string>();
  const store = {
    get: async (key: string) => blobOf(key),
    put: async (key: string, body: Buffer) => {
      written.set(key, body.toString());
    },
    ...parts,
  } as unknown as ObjectStore;
  return { store, written };
}

/** The database's part: the rows to copy, what `event_copy_pictures_done` was given, and the event read after it. */
function database(
  slots: readonly object[],
  fail: (sql: string) => Error | undefined = () => undefined,
) {
  const named: unknown[] = [];
  const { pool, queries } = fakePool((sql, values): FakeAnswer => {
    const error = fail(sql);
    if (error !== undefined) throw error;
    if (sql.includes("event_copy_pictures_done")) {
      named.push(values[2]);
      return { rows: [{ event_copy_pictures_done: 1 }] };
    }
    if (sql.includes("event_copy_pictures(")) return { rows: slots };
    return { rows: [] };
  });
  return { pool, queries, named };
}

const run = async (parts: Partial<CopyPicturesDeps> & Pick<CopyPicturesDeps, "pool">) => {
  const log = vi.fn();
  const event = await copyPictures({ log, ...parts }, TEAM, SOURCE, MADE);
  return { event, log };
};

describe("copyPictures", () => {
  it("does nothing without a media store", async () => {
    const { pool, queries } = database([slot(1)]);
    const { event, log } = await run({ pool });
    expect(event).toBe(MADE);
    expect([queries, log.mock.calls]).toEqual([[], []]);
  });

  it("asks once and writes nothing when the source shows no picture", async () => {
    const { pool, queries, named } = database([]);
    const { store, written } = fakeStore();
    const { event, log } = await run({ pool, storage: store });
    expect(event).toBe(MADE);
    expect(queries).toEqual(["SELECT * FROM event_copy_pictures($1, $2)"]);
    expect([written.size, named, log.mock.calls]).toEqual([0, [], []]);
  });

  it("takes a picture's small copy along where there is one, and the picture without it otherwise", async () => {
    const slots = [1, 2, 3].map((n) => ({
      image: `image-${n}`,
      source_key: at("from", "picture", n),
      target_key: at("to", "picture", n),
    }));
    const { pool, named } = database(slots);
    const { store, written } = fakeStore({
      get: async (key) => {
        if (key === at("from", "picturesmall", 2)) return undefined;
        if (key === at("from", "picturesmall", 3)) throw new StorageError("get", "unavailable");
        return blobOf(key);
      },
    });
    const { log } = await run({ pool, storage: store });
    expect(Object.fromEntries(written)).toEqual({
      [at("to", "picturesmall", 1)]: at("from", "picturesmall", 1),
      [at("to", "picture", 1)]: at("from", "picture", 1),
      [at("to", "picture", 2)]: at("from", "picture", 2),
      [at("to", "picture", 3)]: at("from", "picture", 3),
    });
    expect((named[0] as string[]).toSorted()).toEqual(slots.map((each) => each.image));
    expect(log).not.toHaveBeenCalled();
  });

  it("takes both copies of a banner along, the one still when the other cannot be read", async () => {
    const both = [1, 2].map((n) => ({
      image: `image-${n}`,
      source_key: at("from", "banner", n),
      target_key: at("to", "banner", n),
    }));
    const { store, written } = fakeStore({
      get: async (key) => {
        if (key === at("from", "bannersmall", 2)) throw new StorageError("get", "timeout");
        return blobOf(key);
      },
    });
    await run({ pool: database(both).pool, storage: store });
    expect([...written.keys()].toSorted()).toEqual([
      at("to", "banner", 1),
      at("to", "banner", 2),
      at("to", "bannermedium", 1),
      at("to", "bannermedium", 2),
      at("to", "bannersmall", 1),
    ]);
  });

  it("copies every picture, two at a time, and names them all", async () => {
    const slots = [1, 2, 3, 4, 5].map(slot);
    const { pool, named } = database(slots);
    let now = 0;
    let most = 0;
    const { store, written } = fakeStore({
      get: async (key) => {
        now += 1;
        most = Math.max(most, now);
        await new Promise((done) => setTimeout(done, 5));
        now -= 1;
        return blobOf(key);
      },
    });
    const { log } = await run({ pool, storage: store });
    expect(Object.fromEntries(written)).toEqual(
      Object.fromEntries(slots.map((each) => [each.target_key, each.source_key])),
    );
    expect(most).toBe(2);
    expect((named[0] as string[]).toSorted()).toEqual(slots.map((each) => each.image));
    expect(log).not.toHaveBeenCalled();
  });

  it.each([
    [
      "cannot be read",
      {
        get: async (key: string) => {
          if (key === "from-2") throw new StorageError("get", "unavailable");
          return blobOf(key);
        },
      },
    ],
    ["is gone", { get: async (key: string) => (key === "from-2" ? undefined : blobOf(key)) }],
    [
      "cannot be written",
      {
        put: async (key: string) => {
          if (key === "to-2") throw new StorageError("put", "timeout");
        },
      },
    ],
  ])("leaves out a picture that %s, names the others and says how many", async (_why, parts) => {
    const { pool, named } = database([1, 2, 3].map(slot));
    const { log } = await run({ pool, storage: fakeStore(parts).store });
    expect((named[0] as string[]).toSorted()).toEqual(["image-1", "image-3"]);
    expect(log.mock.calls).toEqual([
      [
        "warn",
        { event: "event.copy_pictures", source: SOURCE, target: TARGET, pictures: 3, written: 2 },
      ],
    ]);
  });

  it("goes on without the pictures a slow store has not written in time", async () => {
    const { pool, named } = database([1, 2, 3].map(slot));
    const late: (() => void)[] = [];
    const { store } = fakeStore({
      put: (key) =>
        key === "to-1" ? Promise.resolve() : new Promise<void>((done) => void late.push(done)),
    });
    const { log } = await run({ pool, storage: store, copyPicturesMs: 30 });
    expect(named).toEqual([["image-1"]]);
    expect(log.mock.calls[0]?.[1]).toMatchObject({ pictures: 3, written: 1 });
    // The late one arrives after all: nothing is named any more.
    for (const done of late) done();
    await new Promise((done) => setTimeout(done, 5));
    expect(named).toEqual([["image-1"]]);
  });

  it("names nothing when nothing was written", async () => {
    const { pool, queries } = database([slot(1)]);
    const { store } = fakeStore({
      get: async () => {
        throw new StorageError("get", "unavailable");
      },
    });
    const { event, log } = await run({ pool, storage: store });
    expect(event).toBe(MADE);
    expect(queries).toHaveLength(1);
    expect(log.mock.calls[0]?.[1]).toMatchObject({ pictures: 1, written: 0 });
  });

  it("names an error that is not the database's in the log", async () => {
    const { pool } = database([slot(1)], () => new RangeError("no"));
    const { event, log } = await run({ pool, storage: fakeStore().store });
    expect(event).toBe(MADE);
    expect(log.mock.calls[0]?.[1]).toMatchObject({ code: "RangeError" });
  });

  it.each([
    ["the pictures are asked for", "event_copy_pictures("],
    ["they are named", "event_copy_pictures_done"],
    ["the event is read again", "FROM event WHERE"],
  ])("answers the event as it was made when the database fails while %s", async (_when, part) => {
    const { pool } = database([slot(1)], (sql) =>
      sql.includes(part) ? pgError({ code: "57014" }) : undefined,
    );
    const { event, log } = await run({ pool, storage: fakeStore().store });
    expect(event).toBe(MADE);
    expect(log.mock.calls).toEqual([
      ["warn", { event: "event.copy_pictures", source: SOURCE, target: TARGET, code: "57014" }],
    ]);
  });
});
