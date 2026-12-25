import { SESSION_CSV_COLUMNS, parseSessionsCsv, type SessionImport } from "@questify/shared";
import type { EventClock } from "#src/lib/agenda-day.ts";

/** Rows of a spreadsheet, pasted or out of a file, as sessions. */

/** What parts the cells: a tab when rows are copied out of a spreadsheet, a comma or a semicolon in a file. */
const MARKS = ["\t", ",", ";"] as const;

const isColumn = (cell: string): boolean => {
  const name = cell
    .replaceAll('"', "")
    .trim()
    .toLowerCase()
    .replaceAll(/[\s-]+/gu, "_");
  return SESSION_CSV_COLUMNS.some((column) => column === name);
};

/**
 * What the rows hold and which of them could not be read, by their number and the reason; null while there is nothing.
 * Rows copied without the line that names the columns are read in the template's own order.
 */
export function readRows(text: string, clock: EventClock): SessionImport | null {
  const rows = text.replace(/^\uFEFF/u, "");
  const first = rows.split(/\r?\n/u).find((line) => line.trim() !== "");
  if (first === undefined) {
    return null;
  }
  const window = { startsAt: clock.startsAt, endsAt: clock.endsAt };
  if (first.split(/[\t,;]/u).some(isColumn)) {
    return parseSessionsCsv(rows, clock.zone, window);
  }
  const parts = (mark: string): number => first.split(mark).length;
  const mark = MARKS.reduce((best, next) => (parts(next) > parts(best) ? next : best));
  const read = parseSessionsCsv(`${SESSION_CSV_COLUMNS.join(mark)}\n${rows}`, clock.zone, window);
  return { ...read, failed: read.failed.map((row) => ({ ...row, line: row.line - 1 })) };
}
