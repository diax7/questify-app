import { hasUnsafeCharacter, placeholdersOf } from "@questify/shared";

const PLACEHOLDER = /\{[a-zA-Z][a-zA-Z0-9]*\}/g;

/** A stretch of a text: a placeholder with its braces, or the words between two of them. */
export type Piece = Readonly<{ text: string; at: number; placeholder: boolean }>;

/** A text cut at its placeholders, so each of them can be drawn apart from the words around it. */
export function piecesOf(text: string): readonly Piece[] {
  const pieces: Piece[] = [];
  let at = 0;
  const words = (until: number) => {
    if (until > at) {
      pieces.push({ text: text.slice(at, until), at, placeholder: false });
    }
  };
  for (const { 0: whole, index } of text.matchAll(PLACEHOLDER)) {
    words(index);
    pieces.push({ text: whole, at: index, placeholder: true });
    at = index + whole.length;
  }
  words(text.length);
  return pieces;
}

/** The placeholders of the shipped text that `text` lacks, by name. */
export const missingFrom = (shipped: string, text: string): readonly string[] => {
  const held = placeholdersOf(text);
  return placeholdersOf(shipped).filter((name) => !held.includes(name));
};

type Span = Readonly<{ from: number; to: number }>;

/** How many characters two texts share at their end. */
function sharedEnd(one: string, other: string): number {
  const most = Math.min(one.length, other.length);
  let count = 0;
  while (count < most && one.at(-1 - count) === other.at(-1 - count)) {
    count += 1;
  }
  return count;
}

/**
 * The part of `before` that went, and what came in its place. What follows the caret was there already, which tells a
 * placeholder pasted in front of another from one pasted into it; only an undo leaves the caret elsewhere.
 */
function changeOf(
  before: string,
  after: string,
  caret: number,
): Readonly<{ gone: Span; came: string }> {
  const kept = before.endsWith(after.slice(caret))
    ? after.length - caret
    : sharedEnd(before, after);
  const to = before.length - kept;
  const end = after.length - kept;
  let from = 0;
  while (from < Math.min(to, end) && before[from] === after[from]) {
    from += 1;
  }
  return { gone: { from, to }, came: after.slice(from, end) };
}

/** The same part with every placeholder it cuts into: one that loses a letter goes whole, one typed into stays whole. */
function wholeSpan(before: string, { from, to }: Span): Span {
  const cut = piecesOf(before)
    .filter(({ placeholder }) => placeholder)
    .map(({ text, at }) => ({ from: at, to: at + text.length }))
    .filter((place) => place.from < to && place.to > from);
  const end = Math.max(to, ...cut.map((place) => place.to));
  return { from: from === to ? end : Math.min(from, ...cut.map((place) => place.from)), to: end };
}

/** What was typed or pasted as one line, with no brace but those of the text's own placeholders. */
function cleaned(came: string, names: readonly string[]): string {
  const line = came.replace(/^[\r\n]+|[\r\n]+$/g, "").replace(/\s*[\t\r\n]+\s*/g, " ");
  const safe = [...line].filter((letter) => !hasUnsafeCharacter(letter)).join("");
  return piecesOf(safe)
    .map(({ text, placeholder }) =>
      placeholder && names.includes(text.slice(1, -1)) ? text : text.replace(/[{}]/g, ""),
    )
    .join("");
}

export type Kept = Readonly<{ text: string; caret: number }>;

/**
 * A text after somebody typed into it, pasted over it or deleted from it, with its placeholders whole: each of them is
 * there or it is not, never half of it, and none that the shipped text does not have (`names`). `after` is what the box
 * holds now and `caret` where its caret stands; the answer is what it should hold, and where the caret goes.
 */
export function keepWhole(
  before: string,
  after: string,
  caret: number,
  names: readonly string[],
): Kept {
  const { gone, came } = changeOf(before, after, caret);
  const whole = wholeSpan(before, gone);
  // A placeholder pasted over another shares its first letters: then they belong to what was pasted.
  const longer = before.slice(whole.from, gone.from) + came;
  const [first] = piecesOf(longer);
  const put = cleaned(first?.placeholder === true ? longer : came, names);
  return {
    text: `${before.slice(0, whole.from)}${put}${before.slice(whole.to)}`,
    caret: whole.from + put.length,
  };
}

/** `text` with the placeholder `name` where the caret or the selection is. */
export function putBack(
  text: string,
  { start, end }: Readonly<{ start: number; end: number }>,
  name: string,
  names: readonly string[],
): Kept {
  const placeholder = `{${name}}`;
  return keepWhole(
    text,
    `${text.slice(0, start)}${placeholder}${text.slice(end)}`,
    start + placeholder.length,
    names,
  );
}
