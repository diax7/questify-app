import { isRecord } from "#src/lib/is-record.ts";

/** Somebody on the event's guest list, with most of the number or the email hidden. */
export type Guest = Readonly<{
  id: string;
  kind: "phone" | "email";
  value: string;
  tag: string | null;
}>;

/** The newest of the list, or the one that was looked for, and how many are on it. */
export type GuestList = Readonly<{ total: number; guests: readonly Guest[] }>;

export function readGuests(body: unknown): GuestList | undefined {
  return isRecord(body) && typeof body["total"] === "number" && Array.isArray(body["guests"])
    ? (body as unknown as GuestList)
    : undefined;
}

/** What an upload did; the lines that are neither a Saudi mobile number nor an email were left out. */
export type GuestsAdded = Readonly<{
  added: number;
  existing: number;
  /** Already on the list, now with another tag. */
  tagged: number;
  invalid: readonly Readonly<{ line: number; text: string }>[];
}>;

/** Lines that one upload takes, and letters in a tag (API.md, T-212). */
export const LINES_PER_UPLOAD = 2000;
export const TAG_LENGTH = 30;

/** What was pasted, a guest in each line. */
export const guestLines = (text: string): readonly string[] =>
  text.split(/\r\n?|\n/).filter((line) => line.trim() !== "");

/** What stays in the box after an upload of these lines: only what has to be written again, as it was written. */
export const linesToFix = (lines: readonly string[], { invalid }: GuestsAdded): string =>
  invalid.map(({ line, text }) => lines[line - 1] ?? text).join("\n");
