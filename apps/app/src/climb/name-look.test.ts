import { describe, expect, it } from "vitest";
import { inParts, nameLook, widthOf } from "#src/climb/name-look.ts";

/** A row of the stairs on the smallest phone and on a usual one, and a block of the podium. */
const SMALL = { width: 118, height: 34 };
const USUAL = { width: 176, height: 42 };
const BLOCK = { width: 105, height: 40 };
const SMALL_BLOCK = { width: 84, height: 40 };
/** As long as a username may be. */
const LONGEST = "@abdulrahman_alqahtani_2030_ksa";

describe("nameLook", () => {
  it("writes a usual name in one line and at its full size", () => {
    expect(nameLook("@Noura", SMALL)).toEqual({
      size: 15,
      line: 19,
      lines: 1,
      parts: true,
      whole: true,
    });
    expect(nameLook("@Noura", BLOCK, 14)).toMatchObject({ size: 14, lines: 1, whole: true });
  });

  it("makes the letters a little smaller before it takes a second line", () => {
    const look = nameLook("@Abdulrahman_99", USUAL);
    expect(look).toMatchObject({ lines: 1, whole: true });
    expect(look.size).toBeGreaterThanOrEqual(13);
  });

  it("never cuts a username, however long, on a step or on a block", () => {
    for (const room of [SMALL, USUAL, BLOCK, SMALL_BLOCK]) {
      const look = nameLook(LONGEST, room);
      expect(look.whole, `${room.width}`).toBe(true);
      expect(look.lines).toBeGreaterThan(1);
      expect(look.lines * look.line).toBeLessThanOrEqual(room.height);
    }
  });

  it("never cuts a full Arabic name of four parts", () => {
    expect(nameLook("عبدالرحمن بن محمد القحطاني", SMALL).whole).toBe(true);
  });

  it("says when even the smallest letters do not hold a name", () => {
    const look = nameLook("a".repeat(120), SMALL);
    expect(look.whole).toBe(false);
    expect(look.lines * look.line).toBeLessThanOrEqual(SMALL.height);
  });

  it("rather makes the letters smaller than it breaks a part that fits in a line of its own", () => {
    // In two lines of large letters the first part would not fit: "@nnnnnnnnnn / _nnnnn".
    const [first, name] = ["@nnnnnnnnnn_", "@nnnnnnnnnn_nnnnn"];
    const room = { width: widthOf(first) * 13.5, height: 38 };
    expect(nameLook(name, room)).toMatchObject({ size: 13, lines: 2, parts: true });
  });

  it("breaks a part only when no line holds it", () => {
    const look = nameLook("@abdulrahmanalmutairialqahtani", BLOCK);
    expect(look).toMatchObject({ parts: false, whole: true });
    expect(nameLook("Alexandra Montgomery-Fitzgerald", BLOCK)).toMatchObject({ parts: true });
  });

  it("begins a word that no line holds in a line of its own, as a phone does", () => {
    // Seven of the letters would still fit beside the first word: a phone does not use that room.
    const [short, long] = ["nn", "nnnnnnnnnnnnnnn"];
    const room = { width: widthOf("nnnnnnnnnnn") * 11, height: 26 };
    expect(nameLook(`${short}${long}`, room)).toMatchObject({ lines: 2, whole: true });
    expect(nameLook(`${short} ${long}`, room).whole).toBe(false);
  });

  it("knows how wide the letters are, a space at the end of a line not counted", () => {
    expect(widthOf("WWWW")).toBeGreaterThan(widthOf("iiii") * 3);
    const room = { width: widthOf("nnnnnnnn") * 13 + 0.5, height: 34 };
    expect(nameLook("nnnnnnnn nnnnnnnn", room)).toMatchObject({ size: 13, lines: 2, parts: true });
  });
});

describe("inParts", () => {
  it("lets a line end after each underscore and changes no letter", () => {
    expect(inParts("@a_b_c")).toBe("@a_\u200Bb_\u200Bc");
    expect(inParts("نورة")).toBe("نورة");
  });
});
