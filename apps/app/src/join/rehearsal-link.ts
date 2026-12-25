import { parseRehearsalCode } from "@questify/shared";

/** The address in a rehearsal's QR code, `questify://rehearsal/XXXX-XXXX`. A phone may hand over its path alone. */
const ADDRESS = /^(?:questify:\/\/)?\/?rehearsal\/([A-Z0-9-]+)\/?$/i;

/**
 * The code in the QR code of a rehearsal (T-211), as the organizer's dashboard shows it, or null for any other text. A
 * code that stands alone is not one: on a path it could be a part of some other link.
 */
export function rehearsalInLink(address: string): string | null {
  const code = ADDRESS.exec(address)?.[1];
  return code === undefined ? null : parseRehearsalCode(code);
}

/** The code of a rehearsal in what a person typed, pasted or scanned to join with: by itself, or in that address. */
export const rehearsalIn = (text: string): string | null =>
  parseRehearsalCode(text) ?? rehearsalInLink(text.trim());
