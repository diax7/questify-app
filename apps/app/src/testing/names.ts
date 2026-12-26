type Element = { name: string | undefined; hidden: boolean; button: boolean; within: Piece[] };
type Piece = string | Element;

/** The tags that hold nothing, as the drawn page writes them. */
const EMPTY = new Set(["img", "input", "br"]);

const elementOf = (more: string): Element => ({
  name: /aria-label="([^"]*)"/u.exec(more)?.[1],
  hidden: more.includes('aria-hidden="true"'),
  button: more.includes('role="button"'),
  within: [],
});

const holds = (tag: string, more: string) => !EMPTY.has(tag) && !more.endsWith("/");

/** The drawn page as a tree. */
function treeOf(html: string): Element {
  const root = elementOf("");
  const open = [root];
  for (const [piece, tag, more = ""] of html.matchAll(/<\/?(\w+)([^>]*)>|[^<]+/gu)) {
    const around = open.at(-1) ?? root;
    if (tag === undefined) around.within.push(piece);
    else if (piece.startsWith("</")) open.pop();
    else {
      const element = elementOf(more);
      around.within.push(element);
      if (holds(tag, more)) open.push(element);
    }
  }
  return root;
}

const read = (piece: Piece): string => {
  if (typeof piece === "string") return piece;
  return piece.hidden ? "" : piece.within.map(read).join(" ");
};

const elementsIn = (piece: Piece): Element[] =>
  typeof piece === "string" || piece.hidden ? [] : [piece, ...piece.within.flatMap(elementsIn)];

const plain = (text: string) =>
  text
    .replaceAll(/[\u2066-\u2069]/gu, "")
    .replaceAll(/\s+/gu, " ")
    .replaceAll("&amp;", "&")
    .trim();

/** The words of a drawn page that are not hidden from a screen reader. */
export const heardIn = (html: string): string => plain(read(treeOf(html)));

/**
 * Every button of a drawn page that has a name of its own, with the words that can be read on it and are not hidden from
 * a screen reader. They have to stand in the name as they are: people who speak to their phone say what they read (axe
 * `label-content-name-mismatch`).
 */
export const namedButtons = (html: string): Readonly<{ name: string; words: string }>[] =>
  elementsIn(treeOf(html)).flatMap((element) =>
    element.button && element.name !== undefined
      ? [{ name: plain(element.name), words: plain(read(element)) }]
      : [],
  );
