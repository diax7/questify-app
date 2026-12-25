/** Letters by how wide they are drawn at the weight of a name, in hundredths of the type size. The first line counts. */
type Widths = readonly (readonly [RegExp, number])[];

/** Stands for one emoji, however many signs it is written with (`lettersIn`). */
const PICTURE = "\uFFFC";

/** DM Sans, and an emoji as wide as the widest of the fonts that devices have for them. */
const LATIN: Widths = [
  [/\uFFFC/, 140],
  [/[ \u00A0.,:;·'’!|ijlI]/, 29],
  [/[frt1()[\]"/]/, 43],
  [/[szFJ7?*]/, 55],
  [/[wM%#€]/, 90],
  [/[mW@→←—]/, 104],
  [/[0ACDGHNOQUVX_&–…]/, 77],
  [/[bdhnopquBKPRY45689]/, 65],
];

/** Noto Arabic inside a word: the letters that go on into the next one are short there. */
const INSIDE: Widths = [
  [/[لنيئبتث]/, 37],
  [/[فقكعغ]/, 52],
  [/[مهجحخ]/, 62],
  [/[طظ]/, 73],
  [/[سشصض]/, 95],
];

/** Noto Arabic at the end of a word, where the same letters swing out, and the letters that never go on. */
const LAST: Widths = [
  [/[اأإآ]/, 39],
  [/[رزء]/, 52],
  [/[دذوؤةمهعغ]/, 65],
  [/[لنيىئجحخقطظ]/, 89],
  [/[بتثفك]/, 116],
  [/[سشصض]/, 147],
];

/** Every other letter, digit and sign of the two alphabets. */
const COMMON = /[!-~‘“”„«»•£\u0600-\u06FF]/;
const OTHER = 61;
/** Of a letter from any other alphabet nothing is known, so it is taken for a wide one. */
const STRANGE = 104;

const EMOJI =
  /\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3|\p{Extended_Pictographic}(?:\p{Emoji_Modifier}|\uFE0F|[\u{E0020}-\u{E007F}]+)?(?:\u200D\p{Extended_Pictographic}(?:\p{Emoji_Modifier}|\uFE0F)?)*/gu;

/** Accents, vowel marks, and the marks that only say how a text runs take no room. */
const NO_ROOM = /[\p{Mn}\p{Cf}]/gu;
const ARABIC = /[\u0621-\u064A]/;

/** The letters of a text that take room, an accented one as the plain one and an emoji as one. */
const lettersIn = (text: string): readonly string[] => [
  ...text.replace(EMOJI, PICTURE).normalize("NFD").replace(NO_ROOM, "").normalize("NFC"),
];

const widthIn = (widths: Widths, letter: string): number | undefined =>
  widths.find(([kind]) => kind.test(letter))?.[1];

const widthOf = (letter: string, next: string): number =>
  (ARABIC.test(next) ? widthIn(INSIDE, letter) : undefined) ??
  widthIn(ARABIC.test(letter) ? LAST : LATIN, letter) ??
  (COMMON.test(letter) ? OTHER : STRANGE);

/**
 * How long a text is on a venue screen, in letters of 0.6 of the type size: a line of "W" is longer than a line of "i",
 * and Arabic is shorter than Latin with as many letters. The style sheets size a name by it (`--len`), so a name is as
 * large as its place allows and never longer.
 */
export function lettersOf(text: string): number {
  const letters = lettersIn(text);
  const width = letters.reduce(
    (sum, letter, index) => sum + widthOf(letter, letters[index + 1] ?? ""),
    0,
  );
  return Math.max(1, Math.ceil(width / 6) / 10);
}

/** The letters a text is written in; `mixed` is Arabic with Latin letters among it. Digits belong to either. */
export type Script = "arabic" | "latin" | "mixed";

export const scriptIn = (text: string): Script => {
  if (!/[\u0600-\u06FF]/u.test(text)) {
    return "latin";
  }
  return /\p{Script=Latin}/u.test(text) ? "mixed" : "arabic";
};

/** How much longer than a break after a word a line may get before a break inside one is the better of the two. */
const INSIDE_A_WORD = 1.3;

/** How good it is to go on in a new line between these two letters, 1 the best; null where a line must not end. */
function breakCost(before: string, after: string, sentence: boolean): number | null {
  if (before === " " || (before === "_" && !sentence)) {
    return after === " " ? null : 1;
  }
  const inside = !sentence && /\p{Ll}/u.test(before) && /[\p{Lu}\p{N}]/u.test(after);
  return inside ? INSIDE_A_WORD : null;
}

/**
 * Where a name goes on in a second line: after a word (`_` or a space), else where a capital or a number begins one, and
 * so that the longer line is as short as it can be. The second part is empty for a name of one word: Arabic letters are
 * joined, and half a word reads as another name. A sentence breaks at its spaces alone, so a name in it stays whole.
 */
export function halvesOf(name: string, sentence = false): readonly [string, string] {
  const letters = [...name];
  let best: readonly [string, string] = [name, ""];
  let shortest = Infinity;
  for (let at = 1; at < letters.length; at += 1) {
    const cost = breakCost(letters[at - 1] ?? "", letters[at] ?? "", sentence);
    if (cost !== null) {
      const halves = [letters.slice(0, at).join(""), letters.slice(at).join("")] as const;
      const length = cost * Math.max(...halves.map(lettersOf));
      if (length < shortest) {
        [best, shortest] = [halves, length];
      }
    }
  }
  return best;
}
