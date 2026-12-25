import { foldWord } from "@questify/shared";

/** A name as people type it: no vowel marks, any alef, «ه» for «ة» and «ي» for «ى», no capitals. */
const plain = (text: string): string =>
  foldWord("ar", text).replaceAll("ة", "ه").replaceAll("ى", "ي").toLowerCase().trim();

/** Whether what was typed stands in one of a thing's names; nothing typed finds everything. */
export const findsName = (typed: string, names: readonly string[]): boolean =>
  names.some((name) => plain(name).includes(plain(typed)));
