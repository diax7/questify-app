import { describe, expect, it } from "vitest";
import type { ObjectStore, StoredBlob } from "#src/storage/client";
import {
  keyInSize,
  readPicture,
  rowKeyOf,
  sizeOf,
  smallKeyOf,
  withSmallCopies,
} from "#src/storage/small";

const at = (kind: string, name = "one.jpg") => `o/org/e/event/${kind}/${name}`;

/** The small copy of a picture: where it is kept, who has one, and what is given where there is none. */
describe("the small copy of a picture", () => {
  it("stands beside each banner, picture and map and each photo of an answer, and beside nothing else", () => {
    for (const kind of ["banner", "picture", "map", "submission"]) {
      expect(smallKeyOf(at(kind))).toBe(at(`${kind}small`));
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
    expect(without.map(smallKeyOf)).toEqual(without.map(() => undefined));
    expect([at("ticketsmall"), at("logosmall", "one.png")].map(rowKeyOf)).toEqual([
      at("ticketsmall"),
      at("logosmall", "one.png"),
    ]);
  });

  it("goes with its picture, each key once", () => {
    expect(withSmallCopies([at("picturesmall"), at("picture"), at("ticket")])).toEqual([
      at("picturesmall"),
      at("picture"),
      at("ticket"),
    ]);
    expect(withSmallCopies([at("banner")])).toEqual([at("banner"), at("bannersmall")]);
    expect(withSmallCopies([at("submission")])).toEqual([at("submission"), at("submissionsmall")]);
    expect(withSmallCopies([])).toEqual([]);
  });

  it("is asked for by a name of the fixed list, never a number", () => {
    expect([sizeOf({}), sizeOf(undefined), sizeOf({ size: "small" })]).toEqual([
      undefined,
      undefined,
      "small",
    ]);
    for (const size of ["400", 400, "SMALL", "", null, ["small"], "large"]) {
      expect(sizeOf({ size }), String(size)).toBeNull();
    }
    expect(keyInSize(at("picture"), undefined)).toBe(at("picture"));
    expect(keyInSize(at("picture"), "small")).toBe(at("picturesmall"));
    expect(keyInSize(at("logo", "one.png"), "small")).toBe(at("logo", "one.png"));
  });

  it("gives the picture where no small copy was made, and nothing for a key without bytes", async () => {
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
    reads.length = 0;
    expect(await read(large, [small])).toBeUndefined();
    expect(reads).toEqual([large]);
  });
});
