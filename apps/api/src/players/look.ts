/** The frame a player wears, as a read says it (migration 0256); null when they wear none or are hidden from the reader. */
export const frameOf = (row: Readonly<Record<string, unknown>>): string | null =>
  typeof row["frame"] === "string" ? row["frame"] : null;
