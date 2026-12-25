import type { Language } from "@questify/shared";

/** The request header in which `proxy.ts` tells a page its own address, which a server page cannot read by itself. */
export const PATH_HEADER = "x-questify-path";

/**
 * The pages someone comes back to after signing in: the console, an organizer's dashboard and the account, by a path of
 * plain words and ids. Nothing else is ever followed, so an address someone else has written cannot send a person who
 * has just signed in to another site, or to a page that acts on a token.
 */
const PAGE = /^\/(?:ar|en)(\/(?:console|organizers|account)(?:\/[\w-]+)*)(?:\?([^#]*))?$/;
/** What a page's own filters and searches write after the `?`: names, each with a plain or an escaped value. */
const QUERY = /^[\w-]+=[\w%.*+-]*(?:&[\w-]+=[\w%.*+-]*)*$/;
/** Room for a search of some 150 Arabic letters. The sign-in page's address holds it escaped once more. */
const LONGEST = 1000;

/** The query to come back with, `?` included: nothing when it is too long, or not made of plain names and values. */
const keptQuery = (query = ""): string =>
  query.length <= LONGEST && QUERY.test(query) ? `?${query}` : "";

/**
 * The address to go to after signing in, in the language the person signed in with; null when it is not one of ours. A
 * page whose query cannot be kept opens without it.
 */
export function returnPath(next: unknown, language: Language): string | null {
  const page = typeof next === "string" ? PAGE.exec(next) : null;
  const path = page?.[1] ?? "";
  return path === "" || path.length > LONGEST ? null : `/${language}${path}${keptQuery(page?.[2])}`;
}

/** The sign-in page: `ended` says why it is shown, and `from` is the page to come back to, when it is one of ours. */
export function signInPath(
  language: Language,
  { ended = false, from = null }: Readonly<{ ended?: boolean; from?: string | null }> = {},
): string {
  const next = returnPath(from, language);
  const query = new URLSearchParams([
    ...(ended ? [["ended", "1"]] : []),
    ...(next === null ? [] : [["next", next]]),
  ]).toString();
  return `/${language}/sign-in${query === "" ? "" : `?${query}`}`;
}
