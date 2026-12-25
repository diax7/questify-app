import type { MemberSponsor } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { roomOfEnd, roomOfSign, roomOfStop } from "#src/trail/trail-room.ts";

const named = { id: "s", name: { en: "Lamps", ar: "مصابيح" }, banner: null } as MemberSponsor;
const pictured = { ...named, banner: "banner-id" } as MemberSponsor;
/** The road on the narrowest phone, at its normal text size. */
const small = { width: 284, words: 1 };
const told = (title: string) => ({ title, points: "+50", mark: null });
const mark = { label: "×2", tone: "hot" } as const;

describe("the room that more lines take on the trail", () => {
  it("gives a plain stop none, and one with a sponsor a line for its name", () => {
    const plain = { title: "Secret word", points: "+50", mark };
    expect(roomOfStop(plain, undefined)).toBe(0);
    expect(roomOfStop(plain, named)).toBeGreaterThanOrEqual(34);
  });

  it("gives the next stop's card a line for a long title, and one for its fact beside its points", () => {
    const short = { title: "Secret word", points: "+50", mark: null };
    const long = { ...short, title: "Find the astronomer who names the falcon" };
    expect(roomOfStop(short, undefined, small)).toBe(0);
    expect(roomOfStop(long, undefined, small)).toBeGreaterThanOrEqual(24);
    expect(roomOfStop({ ...long, mark }, undefined, small)).toBeGreaterThan(
      roomOfStop(long, undefined, small),
    );
  });

  it("counts a title's lines by its words, the room beside the road and the phone's text size", () => {
    // On a small phone none of the three words shares its line.
    const parted = told("Photograph astronomers together");
    expect(roomOfStop(parted, undefined, small)).toBeGreaterThanOrEqual(24);
    expect(roomOfStop(parted, undefined, { width: 380, words: 1 })).toBe(0);
    expect(roomOfStop(parted, undefined, { width: 380, words: 1.4 })).toBeGreaterThanOrEqual(24);
    // One word that is longer than a line is parted, and so takes two.
    expect(
      roomOfStop(told("Photograph internationalists"), undefined, small),
    ).toBeGreaterThanOrEqual(24);
  });

  it("gives a sign a line for every fact it says, and a banner its whole height", () => {
    const quiet = { facts: [], shut: null };
    const again = "Starts again at 6";
    const fact = { icon: "repeat-outline", words: again, said: again } as const;
    expect(roomOfSign(quiet, undefined, 354)).toBe(0);
    expect(roomOfSign({ ...quiet, facts: [fact] }, undefined, 354)).toBeGreaterThan(20);
    expect(roomOfSign(quiet, pictured, 354) - roomOfSign(quiet, named, 354)).toBeCloseTo(118);
  });

  it("gives the gate its words only when it stands open", () => {
    expect(roomOfEnd(false)).toBe(0);
    expect(roomOfEnd(true)).toBeGreaterThan(40);
  });
});
