import { EXPEDITION } from "@questify/shared";

export type CalendarEntry = Readonly<{
  id: string;
  name: string;
  venue: string;
  startsAt: string;
  endsAt: string;
}>;

const utc = (date: Date) =>
  date
    .toISOString()
    .replaceAll(/[-:]/gu, "")
    .replace(/\.\d{3}Z$/u, "Z");

const escapeText = (content: string) =>
  content
    .replaceAll("\\", "\\\\")
    .replaceAll(/\r\n|\r|\n/gu, "\\n")
    .replaceAll(/[,;]/gu, "\\$&");

/** iCalendar folds long lines at 75 octets, keeping Arabic and emoji code points intact. */
function fold(line: string): string {
  const encoder = new TextEncoder();
  let written = 0;
  let result = "";
  for (const glyph of line) {
    const width = encoder.encode(glyph).length;
    if (written + width > 75) {
      result += "\r\n ";
      written = 1;
    }
    result += glyph;
    written += width;
  }
  return result;
}

/** The event's API instants are UTC, so the calendar can show them in its owner's time zone. */
export function eventCalendar(event: CalendarEntry, stamp: Date): string {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//${escapeText(EXPEDITION.name)}//Events//EN`,
    "BEGIN:VEVENT",
    `UID:${escapeText(event.id)}`,
    `DTSTAMP:${utc(stamp)}`,
    `DTSTART:${utc(new Date(event.startsAt))}`,
    `DTEND:${utc(new Date(event.endsAt))}`,
    `SUMMARY:${escapeText(event.name)}`,
    `LOCATION:${escapeText(event.venue)}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ]
    .map(fold)
    .join("\r\n");
}
