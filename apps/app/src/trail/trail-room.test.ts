import type { MemberSponsor } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { roomOfEnd, roomOfSign, roomOfStop } from "#src/trail/trail-room.ts";

const named = { id: "s", name: { en: "Lamps", ar: "مصابيح" }, banner: null } as MemberSponsor;
const pictured = { ...named, banner: "banner-id" } as MemberSponsor;
const mark = { label: "×2", tone: "hot" } as const;

describe("the room that more lines take on the trail", () => {
  it("gives a plain stop none, and one with a sponsor a line for its name", () => {
    const plain = { title: "Secret word", points: "+50", mark };
    expect(roomOfStop(plain, undefined, false)).toBe(0);
    expect(roomOfStop(plain, named, false)).toBeGreaterThanOrEqual(34);
  });

  it("gives the next stop's card a line for a long title, and one for its fact beside its points", () => {
    const short = { title: "Secret word", points: "+50", mark: null };
    const long = { ...short, title: "Find the astronomer who names the falcon" };
    expect(roomOfStop(short, undefined, true)).toBe(0);
    expect(roomOfStop(long, undefined, true)).toBeGreaterThanOrEqual(24);
    expect(roomOfStop({ ...long, mark }, undefined, true)).toBeGreaterThan(
      roomOfStop(long, undefined, true),
    );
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
