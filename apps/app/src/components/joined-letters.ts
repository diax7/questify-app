import { Children, type ReactNode } from "react";

const MARKS = "[\\u064B-\\u0652\\u0670]*";
/** Letters that hold on to the next one, but ل: all others stand open to it, as ا د ذ ر ز و do. */
const HOLDS = "[\\u0626\\u0628\\u062A-\\u062E\\u0633-\\u063A\\u0641-\\u0643\\u0645-\\u0647\\u064A]";
/** Letters that take the hand of the one before: all but ء. */
const TAKES = "[\\u0622-\\u063A\\u0641-\\u064A]";
/** The same without an ا of any kind: لا is one shape of two letters, and stays one. */
const TAKES_LAM = "[\\u0624\\u0626\\u0628-\\u063A\\u0641-\\u064A]";
const JOINT = new RegExp(`${HOLDS}${MARKS}(?=${TAKES})|\\u0644${MARKS}(?=${TAKES_LAM})`, "gu");
/** Without a width of its own, it keeps the letter before it in the shape that reaches for the next one. */
const JOINER = "\u200D";

/**
 * Arabic words for a text that Android may cut. It cuts between two letters and counts with their joined shapes; the last
 * letter then stands alone, which is wider, and pushes the three dots out of the text's box. With a joiner behind every
 * letter that holds on to the next one it keeps the shape that was counted, and the dots stay.
 */
export const heldTogether = (text: string): string => text.replace(JOINT, `$&${JOINER}`);

const held = (word: ReactNode): ReactNode => (typeof word === "string" ? heldTogether(word) : word);

/** The words of a text of so many `lines`. One that is never cut, with no number or with 0, stays as it came. */
export function wordsHeldTogether(words: ReactNode, lines: number | undefined): ReactNode {
  if (lines === undefined || lines === 0) return words;
  return Array.isArray(words) ? Children.map(words, held) : held(words);
}
