import { isRecord } from "#src/lib/is-record.ts";

/** A name or a venue as the API gives it: either language may be missing. */
export type Text = Readonly<{ ar: string | null; en: string | null }>;

export const isText = (value: unknown): value is Text =>
  isRecord(value) &&
  (value["ar"] === null || typeof value["ar"] === "string") &&
  (value["en"] === null || typeof value["en"] === "string");
