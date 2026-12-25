/** The name of what is the player's own among the parts of Home. */
export const OWN = "own";

type Heights = ReadonlyMap<string, number>;

/** `first`: the organizer's parts in the first half of the page. `alone`: nothing would stand in the other one. */
export type Dealt = Readonly<{ first: ReadonlySet<string>; alone: boolean }>;

const sum = (keys: readonly string[], heights: Heights): number =>
  keys.reduce((all, key) => all + (heights.get(key) ?? 0), 0);

/**
 * How the parts of Home stand in the two halves of a wide page, by the height of each. What is the player's own is always in
 * the first: the last parts go under it, and the organizer's first one starts the other half. Where nothing is the
 * player's own, the first parts start the page, as in the columns of a newspaper. Either way both halves end as near to
 * each other as whole parts allow.
 */
export function halvesOf(parts: readonly string[], heights: Heights): Dealt {
  const own = heights.get(OWN) ?? 0;
  const there = parts.filter((key) => (heights.get(key) ?? 0) > 0);
  const all = own + sum(there, heights);
  const uneven = (run: readonly string[]) => Math.abs(all - 2 * (own + sum(run, heights)));
  const runs =
    own > 0
      ? [[], ...there.map((_, at) => there.slice(-at - 1))]
      : there.map((_, at) => there.slice(0, at + 1));
  const best = runs.reduce((one, run) => (uneven(run) < uneven(one) ? run : one), runs[0] ?? []);
  return { first: new Set(best), alone: best.length === there.length };
}

/**
 * Deals the parts out. It takes in how high each of them is, and answers once all are known, and after that only when a part
 * has something to show for the first time: no part changes sides because another one grew, or went, while a person reads.
 */
export function halvesDealer() {
  const heights = new Map<string, number>();
  const seen = new Set<string>();
  return (parts: readonly string[], key: string, height: number): Dealt | null => {
    heights.set(key, height);
    const all = [OWN, ...parts];
    if (all.some((one) => !heights.has(one))) return null;
    const news = all.filter((one) => (heights.get(one) ?? 0) > 0 && !seen.has(one));
    if (news.length === 0) return null;
    for (const one of news) seen.add(one);
    return halvesOf(parts, heights);
  };
}
