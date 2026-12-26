import { createElement as h, type ReactNode } from "react";
import { vi } from "vitest";

/**
 * What a test reads of the drawn parts of the market lane. Import it before them: a drawing in a test loads no picture, so
 * every picture and the paper of a ticket write into the HTML which one they are.
 */
vi.mock("#src/souk/Paper.tsx", () => ({
  Paper: ({ used, children }: Readonly<{ used?: boolean; children?: ReactNode }>) =>
    h("section", { "data-paper": used === true ? "used" : "waiting" }, children),
  Perforation: () => null,
}));
vi.mock("#src/art/Art.tsx", () => ({
  Art: ({ name, size }: Readonly<{ name: string; size: number }>) =>
    h("i", { "data-art": name, "data-size": size }),
}));

const SIGNS: Readonly<Record<string, string>> = { "&#x27;": "'", "&quot;": '"', "&amp;": "&" };
const plain = (text: string): string =>
  text.replaceAll(/&(?:#x27|quot|amp);/gu, (sign) => SIGNS[sign]!);

/** Everything that can be read on the screen, in one line. */
export const wordsOf = (html: string): string =>
  plain(html.replaceAll(/<[^>]+>/gu, " "))
    .replaceAll(/\s+/gu, " ")
    .trim();

/** The papers of the tickets, in their order. */
export const papersOf = (html: string): readonly string[] =>
  [...html.matchAll(/data-paper="(\w+)"/gu)].map(([, paper = ""]) => paper);

export const hasArt = (html: string, name: string): boolean => html.includes(`data-art="${name}"`);

/** What a screen reader says for a part: the label it has, or else its words, among which a labelled one says its own label. */
const heard = (about: string, inside: string): string =>
  plain(
    /aria-label="([^"]*)"/u.exec(about)?.[1] ??
      wordsOf(inside.replaceAll(/<(\w+)[^>]*aria-label="([^"]*)"[^>]*>.*?<\/\1>/gsu, " $2 ")),
  );

/** Each button: what a screen reader calls it, and whether it can be pressed. */
export const buttonsOf = (html: string): readonly (readonly [name: string, on: boolean])[] =>
  [...html.matchAll(/<(button|div)((?=[^>]*role="button")[^>]*)>(.*?)<\/\1>/gsu)].map(
    ([, , about = "", inside = ""]) => [
      heard(about, inside),
      !about.includes('aria-disabled="true"'),
    ],
  );
