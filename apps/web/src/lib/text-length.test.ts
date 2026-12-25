import { describe, expect, it } from "vitest";
import { halvesOf, lettersOf, scriptIn } from "#src/lib/text-length.ts";

/** Texts and their width as the browser drew them (DM Sans and Noto Arabic, weight 650), in letters of 0.6 of the size. */
const DRAWN: readonly (readonly [string, number])[] = [
  ["Abdulrahman_bin_Mohammed_AlQah", 31.7],
  ["Mohammed_WWWWWWWWWWWWWWWWWWWWW", 46.1],
  ["Salman_AlQahtani99", 17.3],
  ["Riyadh Lantern Trail", 16],
  ["Arts and handmade crafts", 21.2],
  ["Khalid_The_Lantern_Keeper_2026", 28.9],
  ["RIYADH123456", 11.7],
  ["نورة بنت عبدالعزيز بن عبدالرحمن آل الشيخ الدوسري القحطاني", 43.1],
  ["عبدالرحمن بن خالد بن محمد العتيبي", 24.4],
  ["فيصل بن عبدالله العتيبي الشمري", 22.4],
  ["سلمان القحطاني", 11.7],
  ["جود", 2.7],
  // Letters that swing out at the end of a word are two to three times as wide there as inside one.
  ["منال طلال إسماعيل خليل جميل", 22.6],
  ["ثابت شريف لطيف عارف", 17.4],
  ["حبيب طالب غالب نجيب", 17.6],
  ["قيس عباس فراس إلياس", 18],
  // Accents take no room of their own.
  ["José Ángel Öztürk ÇAĞLAR", 21.9],
];

describe("lettersOf", () => {
  it.each(DRAWN)(
    "%s is never taken for shorter than it is, and hardly for longer",
    (text, drawn) => {
      expect(lettersOf(text)).toBeGreaterThanOrEqual(drawn * 0.98);
      expect(lettersOf(text)).toBeLessThanOrEqual(drawn * 1.2);
    },
  );

  it("gives accents, vowel marks and direction marks no width", () => {
    expect(lettersOf("مُحَمَّد")).toBe(lettersOf("محمد"));
    expect(lettersOf("\u2068Saud\u2069")).toBe(lettersOf("Saud"));
    expect(lettersOf("ÇAĞLAR ÖZIL")).toBe(lettersOf("CAGLAR OZIL"));
  });

  it("counts an emoji as one picture of its own width, however many signs it is written with", () => {
    const EMOJI = ["👍", "👎🏽", "❤️", "👨‍👩‍👧", "🇸🇦", "1️⃣", "🏴󠁧󠁢󠁥󠁮󠁧󠁿", "☕"];
    // Drawn 1.25 of the type size wide by one device's font and 1.37 by another's.
    expect(EMOJI.map(lettersOf)).toEqual(EMOJI.map(() => 2.4));
    expect(lettersOf("نعم 👍👍")).toBeGreaterThanOrEqual(lettersOf("نعم ") + (2 * 1.37) / 0.6);
  });

  it("takes a letter it does not know for a wide one, so a name never leaves its place", () => {
    for (const letter of "ЩЮЖŒ山田김") {
      expect(lettersOf(letter.repeat(10)), letter).toBeGreaterThanOrEqual(10 / 0.6);
    }
  });

  it("is never less than one, so an empty text cannot ask for an endless size", () => {
    expect(lettersOf("")).toBe(1);
    expect(lettersOf("i")).toBe(1);
  });
});

describe("scriptIn", () => {
  const WRITTEN: readonly (readonly [string, string])[] = [
    ["Riyadh Lantern Trail", "latin"],
    ["2026", "latin"],
    ["درب فوانيس الرياض", "arabic"],
    ["موسم الرياض 2026", "arabic"],
    ["كأس Red Bull 2026", "mixed"],
    ["نورة_Diriyah99", "mixed"],
  ];
  it.each(WRITTEN)("%s is %s", (text, script) => {
    expect(scriptIn(text)).toBe(script);
  });
});

describe("halvesOf", () => {
  const BROKEN: readonly (readonly [string, string, string])[] = [
    ["Abdulrahman_bin_Mohammed_AlQah", "Abdulrahman_bin_", "Mohammed_AlQah"],
    ["Lamia_and_Friends_From_Riyadh1", "Lamia_and_Friends_", "From_Riyadh1"],
    ["Salman_AlQahtani99", "Salman_", "AlQahtani99"],
    ["AbdulrahmanBinMohammedAlQahtan", "AbdulrahmanBin", "MohammedAlQahtan"],
    ["عبدالرحمن بن خالد بن محمد العتيبي", "عبدالرحمن بن خالد ", "بن محمد العتيبي"],
    ["نورة_الدرعية", "نورة_", "الدرعية"],
  ];
  it.each(BROKEN)("%s goes on after a word, and keeps every letter", (name, first, second) => {
    expect(halvesOf(name)).toEqual([first, second]);
    expect(halvesOf(name).join("")).toBe(name);
  });

  it("breaks after a word sooner than inside one, unless that line gets much longer", () => {
    expect(halvesOf("Faisal_AlOtaibi")).toEqual(["Faisal_", "AlOtaibi"]);
    expect(halvesOf("Al_KhalidBinWaleedAlMakhzumi")).toEqual(["Al_KhalidBin", "WaleedAlMakhzumi"]);
  });

  it("leaves a name of one word whole", () => {
    for (const name of ["Joud", "abdulrahmanbinmohammedalqahtan", "عبدالرحمن", ""]) {
      expect(halvesOf(name)).toEqual([name, ""]);
    }
  });

  it("breaks a sentence at its spaces alone, never inside a name", () => {
    expect(halvesOf("Reem_AlQahtani99 takes the lead", true)).toEqual([
      "Reem_AlQahtani99 ",
      "takes the lead",
    ]);
    expect(halvesOf("Reem_AlQahtani99", true)).toEqual(["Reem_AlQahtani99", ""]);
  });

  it("never begins a line with a space or leaves an empty one", () => {
    expect(halvesOf("Sara  Ali")).toEqual(["Sara  ", "Ali"]);
    expect(halvesOf("Sara_")).toEqual(["Sara_", ""]);
  });
});
