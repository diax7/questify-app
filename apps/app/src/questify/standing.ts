/** Where a post stands to the player: they were there, they are there, it comes next, or it is further up. */
export type Standing = "reached" | "own" | "next" | "later";

export function standingOf(level: number, lit: number): Standing {
  if (level === lit) return "own";
  if (level < lit) return "reached";
  return level === lit + 1 ? "next" : "later";
}
