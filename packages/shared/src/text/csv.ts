/** Characters nobody sees: a soft hyphen, zero-width spaces and joiners, direction marks. A spreadsheet may skip them. */
const UNSEEN = String.raw`\u00AD\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF`;

/** Any whitespace, or a sign that starts a formula in its plain or its full-width form, after any unseen characters. */
const FORMULA_START = new RegExp(String.raw`^[${UNSEEN}]*[\s=+\-@\uFF1D\uFF0B\uFF0D\uFF20]`, "u");

/**
 * One cell of a CSV a team member opens in a spreadsheet: quoted when it holds a delimiter, a quote or a line break,
 * and a text that starts like a formula (`=`, `+`, `-`, `@`, also full-width or behind characters nobody sees) or with
 * any whitespace (a space, tab, carriage return or line feed, which a spreadsheet may skip before reading a formula)
 * gets a leading apostrophe so the spreadsheet reads it as text.
 */
export function csvCell(value: string | number): string {
  const text = typeof value === "number" ? String(value) : value.replace(FORMULA_START, "'$&");
  return /[",;\n\r]/u.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** Rows as CSV lines, each ended by a line break; a file is written in pieces of these. */
export function csvLines(rows: readonly (readonly (string | number)[])[]): string {
  const lineBreak = String.fromCharCode(13, 10);
  return rows.map((row) => row.map((value) => csvCell(value)).join(",") + lineBreak).join("");
}

/** A CSV file as text: a byte-order mark first so Excel reads Arabic, then one line a row. */
export function csvFile(rows: readonly (readonly (string | number)[])[]): string {
  return `﻿${csvLines(rows)}`;
}
