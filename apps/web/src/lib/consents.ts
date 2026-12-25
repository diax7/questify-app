import type { MessageKey, OrganizerDocument } from "@questify/shared";

/** What an organizer agrees to: a sentence for each document. */
export const CONSENTS = {
  terms: "staff.accept.terms",
  dpa: "staff.accept.dpa",
  contentRules: "staff.accept.contentRules",
} as const satisfies Record<OrganizerDocument["field"], MessageKey>;

type Cut = readonly [before: string, name: string, after: string];

/**
 * A consent cut at the name of its document, so that the name itself can be the link. The sentence is legal text and stays
 * as it is written, small letters too. One that does not hold the name is the link as a whole.
 */
export function aroundName(sentence: string, name: string): Cut {
  const at = sentence.toLowerCase().indexOf(name.toLowerCase());
  if (at < 0) return ["", sentence, ""];
  const end = at + name.length;
  return [sentence.slice(0, at), sentence.slice(at, end), sentence.slice(end)];
}
