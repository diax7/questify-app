import type { ProfileItem } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { keepsakeOf, pictured } from "#src/story/keepsake.ts";
import type { Drawn } from "#src/story/picture.ts";
import type { Souvenir } from "#src/story/story-view.ts";

const thing = (
  kind: ProfileItem["kind"],
  visualKey: string | null,
  name: string,
  presentedBy: string | null = null,
): Souvenir => ({
  item: { id: name, kind, name: { ar: name, en: name }, visualKey },
  name,
  presentedBy,
});
const FRAME = thing("frame", "frame-01", "Palm frame");
const HORSE = thing("character", "horse", "Horse");
const TITLE = thing("title", null, "Lamp lighter");
const from = (one: Souvenir, presentedBy: string): Souvenir => ({ ...one, presentedBy });

const namesOf = (souvenirs: readonly Souvenir[]) => keepsakeOf(souvenirs).map(({ name }) => name);
const arts = (look: readonly Drawn[] = []) =>
  look.flatMap((part) => (part.kind === "art" ? [part.art] : []));

describe("keepsakeOf", () => {
  it("is one thing: a character in the frame won with it, else a frame, else a title", () => {
    expect(namesOf([TITLE, FRAME, HORSE])).toEqual(["Horse", "Palm frame"]);
    expect(namesOf([TITLE, FRAME])).toEqual(["Palm frame"]);
    expect(namesOf([TITLE])).toEqual(["Lamp lighter"]);
    expect(namesOf([])).toEqual([]);
  });

  it("takes the one of a kind that somebody gave", () => {
    const given = from({ ...FRAME, name: "Coffee frame" }, "Presented by Riwaq Coffee");
    expect(namesOf([FRAME, given])).toEqual(["Coffee frame"]);
  });

  it("never has the picture of one sponsor under the name of another", () => {
    const [horse, frame] = [from(HORSE, "Presented by A"), from(FRAME, "Presented by B")];
    expect(namesOf([horse, frame])).toEqual(["Horse"]);
    expect(namesOf([horse, from(FRAME, "Presented by A")])).toEqual(["Horse", "Palm frame"]);
  });
});

describe("pictured", () => {
  it("shows a character in its frame, with the line of whoever gave one of them", () => {
    const shown = pictured([HORSE, from(FRAME, "Presented by A")]);
    expect(arts(shown?.look)).toEqual(["avatar-horse", "frame-01"]);
    expect(shown?.presentedBy).toBe("Presented by A");
  });

  it("puts a lantern into a frame nobody wears, never a face", () => {
    const [ground, held] = pictured([FRAME])?.look ?? [];
    expect(ground).toMatchObject({ kind: "plate" });
    expect(held).toMatchObject({ kind: "art", art: "lantern-lit" });
  });

  it("writes a title on its plate", () => {
    expect(pictured([TITLE])?.look.at(-1)).toMatchObject({ kind: "text", text: "Lamp lighter" });
  });

  it("shows Questify's own mark for a thing this version has no picture of, and nothing for none", () => {
    const later = pictured([thing("frame", "frame-from-the-future", "New")]);
    expect(arts(later?.look)).toEqual(["mark"]);
    expect(pictured([])).toBeNull();
  });

  it("keeps everything that is drawn as high as it says", () => {
    for (const kept of [[HORSE, FRAME], [HORSE], [FRAME], [TITLE]]) {
      const { look = [], high = 0 } = pictured(kept) ?? {};
      for (const part of look) {
        if (part.kind === "art" && part.within !== undefined) continue;
        expect(Math.abs(part.y)).toBeLessThanOrEqual(high / 2);
        expect(part.y + part.height).toBeLessThanOrEqual(high / 2);
      }
    }
  });
});
