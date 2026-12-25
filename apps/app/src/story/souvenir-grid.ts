import type { ProfileItem } from "@questify/shared";
import type { Souvenir } from "#src/story/story-view.ts";

/** The page has room for so many; the picture at the end says how many more there were. */
const MOST = 6;
export const GAP = 14;

/** The souvenirs a page shows. What has a picture stands before the plates, so no row begins with a gap. */
export function onPage<One extends Pick<Souvenir, "item">>(
  souvenirs: readonly One[],
): readonly One[] {
  const shown = souvenirs.slice(0, MOST);
  const plates = shown.filter(({ item }) => item.kind === "title");
  return [...shown.filter((one) => !plates.includes(one)), ...plates];
}

export type Grid = Readonly<{
  /** How large a face is that wears one. */
  size: number;
  column: number;
  /** A title says its name on a plate, and gets the room of two for it. */
  plate: number;
}>;

/** One stands alone and large, two and three beside each other, and more in rows. */
export function souvenirGrid(kinds: readonly ProfileItem["kind"][], width: number): Grid {
  const alone = Math.min(width, 260);
  if (kinds.length <= 1) return { size: 148, column: alone, plate: alone };
  const cells = kinds.reduce((sum, kind) => sum + (kind === "title" ? 2 : 1), 0);
  const across = cells === 2 || cells === 4 ? 2 : 3;
  const column = Math.min(150, Math.floor((width - (across - 1) * GAP) / across));
  return { size: Math.min(cells > 3 ? 84 : 104, column), column, plate: 2 * column + GAP };
}
