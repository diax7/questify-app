import { describe, expect, it } from "vitest";
import type { ObjectStore, StoredBlob } from "#src/storage/client";
import {
  copyKeyOf,
  copyKeysOf,
  keyInSize,
  readPicture,
  rowKeyOf,
  sizeOf,
  sizesOf,
  withCopies,
} from "#src/storage/small";

const at = (kind: string, name = "one.jpg") => `o/org/e/event/${kind}/${name}`;

/** The copies of a picture: where they are kept, which kind has which, and what is given where there is none. */
describe("the copies of a picture", () => {
  it("are a small one beside each banner, picture and map and each photo of an answer, and beside nothing else", () => {
    for (const kind of ["banner", "picture", "map", "submission"]) {
      expect(copyKeyOf(at(kind), "small")).toBe(at(`${kind}small`));
      expect(rowKeyOf(at(`${kind}small`))).toBe(at(kind));
      expect(rowKeyOf(at(kind))).toBe(at(kind));
    }
    const without = [
      at("logo", "one.png"),
      at("icon", "one.png"),
      at("ticket"),
      at("picturesmall"),
      at("submissionsmall"),
      at("banner", "one.png"),
      `${at("picture")}/more`,
      "",
    ];
    expect(without.flatMap(copyKeysOf)).toEqual([]);
    expect([at("ticketsmall"), at("logosmall", "one.png")].map(rowKeyOf)).toEqual([
      at("ticketsmall"),
      at("logosmall", "one.png"),
    ]);
  });

  it("are a medium one beside a banner alone", () => {
    expect(copyKeyOf(at("banner"), "medium")).toBe(at("bannermedium"));
    expect(rowKeyOf(at("bannermedium"))).toBe(at("banner"));
    for (const kind of ["picture", "map", "submission", "ticket", "bannersmall", "bannermedium"]) {
      expect(copyKeyOf(at(kind), "medium"), kind).toBeUndefined();
    }
    expect(rowKeyOf(at("picturemedium"))).toBe(at("picturemedium"));
    expect(copyKeysOf(at("banner"))).toEqual([
      ["small", at("bannersmall")],
      ["medium", at("bannermedium")],
    ]);
    expect([sizesOf("banner"), sizesOf("map"), sizesOf("ticket")]).toEqual([
      ["small", "medium"],
      ["small"],
      [],
    ]);
  });

  it("go with their picture, each key once", () => {
    expect(withCopies([at("picturesmall"), at("picture"), at("ticket")])).toEqual([
      at("picturesmall"),
      at("picture"),
      at("ticket"),
    ]);
    expect(withCopies([at("banner")])).toEqual([
      at("banner"),
      at("bannersmall"),
      at("bannermedium"),
    ]);
    expect(withCopies([at("submission")])).toEqual([at("submission"), at("submissionsmall")]);
    expect(withCopies([])).toEqual([]);
  });

  it("are asked for by a name of the fixed list, never a number", () => {
    expect([{}, undefined, { size: "small" }, { size: "medium" }].map(sizeOf)).toEqual([
      undefined,
      undefined,
      "small",
      "medium",
    ]);
    for (const size of ["400", 400, "SMALL", "", null, ["small"], "large"]) {
      expect(sizeOf({ size }), String(size)).toBeNull();
    }
    expect(keyInSize(at("picture"), undefined)).toBe(at("picture"));
    expect(keyInSize(at("picture"), "small")).toBe(at("picturesmall"));
    expect(keyInSize(at("logo", "one.png"), "small")).toBe(at("logo", "one.png"));
    expect(keyInSize(at("banner"), "medium")).toBe(at("bannermedium"));
    // Only a banner has a medium copy: every other picture is given whole.
    expect(keyInSize(at("picture"), "medium")).toBe(at("picture"));
  });

  it("give the picture where they were not made, and nothing for a key without bytes", async () => {
    const reads: string[] = [];
    const storeOf = (held: readonly string[]) =>
      ({
        get: async (key: string) => {
          reads.push(key);
          return held.includes(key) ? ({ body: Buffer.from(key) } as StoredBlob) : undefined;
        },
      }) as unknown as ObjectStore;
    const read = async (key: string, held: readonly string[]) =>
      (await readPicture(storeOf(held), key))?.body.toString();
    const [large, small] = [at("picture"), at("picturesmall")];
    expect(await read(small, [large, small])).toBe(small);
    expect(await read(small, [large])).toBe(large);
    expect(await read(small, [])).toBeUndefined();
    expect(await read(at("bannermedium"), [at("banner")])).toBe(at("banner"));
    reads.length = 0;
    expect(await read(large, [small])).toBeUndefined();
    expect(reads).toEqual([large]);
  });
});
