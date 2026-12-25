import type { Souvenir } from "#src/story/story-view.ts";

/** The page has room for so many. */
const MOST = 6;
export const GAP = 14;

/** What the player takes home, as it hangs together: what has a picture, and under it the titles on their plates. */
export type Collection<One> = Readonly<{ rounds: readonly One[]; plates: readonly One[] }>;

export function onPage<One extends Pick<Souvenir, "item">>(
  souvenirs: readonly One[],
): Collection<One> {
  const shown = souvenirs.slice(0, MOST);
  const isPlate = ({ item }: One) => item.kind === "title";
  return { rounds: shown.filter((one) => !isPlate(one)), plates: shown.filter(isPlate) };
}

/** Two and two for four, which three beside each other would leave with a gap. */
const besideEachOther = (count: number): number => {
  if (count <= 1) return 1;
  return count === 2 || count === 4 ? 2 : 3;
};

/** How high the name under a round is with the air over it, and who gave it. */
const NAME = 25;
const GIVEN = 23;
/** How large a round is on a phone: one alone, those in one row, those in two; and the least that shows a frame's work. */
const LARGEST = [148, 104, 92] as const;
const LEAST = 64;
const COLUMN = 164;
/** On a page wider than a phone's they grow with it, up to this. */
const WIDE = 400;
const GROWS = 1.25;

export type Grid = Readonly<{ size: number; column: number }>;

/**
 * The rounds alone make the rows, so none has a gap, and are as large as the sky lets them be with the words under them.
 * `high` is that sky. The plates in the middle below may hang before the town.
 */
export function souvenirGrid(
  rounds: readonly Pick<Souvenir, "presentedBy">[],
  { width, high }: Readonly<{ width: number; high: number }>,
): Grid {
  const across = besideEachOther(rounds.length);
  const grown = Math.min(GROWS, Math.max(1, width / WIDE));
  const most = Math.floor((width - (across - 1) * GAP) / across);
  const column = Math.min(across === 1 ? width : Math.round(COLUMN * grown), most);
  const rows = Math.max(1, Math.ceil(rounds.length / across));
  const given = new Set(
    rounds.flatMap(({ presentedBy }, index) =>
      presentedBy === null ? [] : [Math.floor(index / across)],
    ),
  );
  const words = rows * NAME + given.size * GIVEN + (rows - 1) * GAP;
  const largest = grown * (LARGEST[across === 1 ? 0 : Math.min(rows, 2)] ?? LEAST);
  const fits = Math.min(Math.round(largest), column, Math.floor((high - words) / rows));
  return { size: Math.max(LEAST, fits), column };
}
