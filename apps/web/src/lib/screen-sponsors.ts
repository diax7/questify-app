import { SPONSOR_TIERS, type SponsorTier } from "@questify/shared";
import type { ScreenSponsor } from "#src/lib/big-screen.ts";
import { isolate } from "#src/lib/language.ts";

/**
 * How the sponsors stand on the big screen (ADR-855): one row per tier or more, the higher tier the taller, and as many
 * pages as they need. An event may have a hundred of them.
 */

/** One row of plates: its height next to the other rows' heights, and who stands in it. */
export type SponsorRow = Readonly<{
  key: string;
  weight: number;
  sponsors: readonly ScreenSponsor[];
}>;

/** A tier's height, and how many stand side by side on a wide screen and on an upright one. */
const TIERS: Readonly<
  Record<SponsorTier, Readonly<{ weight: number; wide: number; upright: number }>>
> = {
  platinum: { weight: 6, wide: 2, upright: 1 },
  gold: { weight: 5, wide: 3, upright: 2 },
  silver: { weight: 4, wide: 4, upright: 2 },
  bronze: { weight: 3, wide: 5, upright: 3 },
  partner: { weight: 3, wide: 5, upright: 3 },
};

/** The heights one page holds: a wide screen holds three rows of partners, an upright one twice as much. */
const PAGE = { wide: 13, upright: 24 } as const;

/** Sponsors in rows of at most `max`, as even as they come: six in rows of five are three and three. */
function rowsOf(
  sponsors: readonly ScreenSponsor[],
  max: number,
): readonly (readonly ScreenSponsor[])[] {
  const rows = Math.ceil(sponsors.length / max);
  const each = Math.floor(sponsors.length / rows);
  const longer = sponsors.length % rows;
  let from = 0;
  return Array.from({ length: rows }, (_, index) => {
    const row = sponsors.slice(from, from + each + (index < longer ? 1 : 0));
    from += row.length;
    return row;
  });
}

/** The rows, page after page, each page as full as `holds` allows. */
function filled(rows: readonly SponsorRow[], holds: number): readonly (readonly SponsorRow[])[] {
  const pages: SponsorRow[][] = [];
  let left = 0;
  for (const row of rows) {
    if (row.weight > left) {
      pages.push([]);
      left = holds;
    }
    pages.at(-1)?.push(row);
    left -= row.weight;
  }
  return pages;
}

/**
 * The pages of the sponsors scene, each a list of rows from the highest tier down. There are as few pages as can be, and
 * they are as even as they come, so nobody stands alone on a last page.
 */
export function sponsorPages(
  sponsors: readonly ScreenSponsor[],
  upright: boolean,
): readonly (readonly SponsorRow[])[] {
  const side = upright ? "upright" : "wide";
  const rows = SPONSOR_TIERS.flatMap((tier) =>
    rowsOf(
      sponsors.filter((one) => one.tier === tier),
      TIERS[tier][side],
    ).map((row, index): SponsorRow => ({
      key: `${tier}:${index}`,
      weight: TIERS[tier].weight,
      sponsors: row,
    })),
  );
  const full = filled(rows, PAGE[side]);
  const even = Array.from({ length: PAGE[side] }, (_, index) => filled(rows, index + 1));
  return even.find((pages) => pages.length === full.length) ?? full;
}

/** How many letters one line of names holds before it would get small. */
const LINE_LETTERS = { wide: 60, upright: 46 } as const;
const BETWEEN = "  ·  ";

/** The names of one turn in one line: as many as it holds, the next turn goes on with the others. */
export function sponsorLine(names: readonly string[], turn: number, upright: boolean): string {
  const room = LINE_LETTERS[upright ? "upright" : "wide"];
  const lines: string[][] = [];
  for (const name of names) {
    const last = lines.at(-1);
    if (last === undefined || [...last, name].join(BETWEEN).length > room) {
      lines.push([name]);
    } else {
      last.push(name);
    }
  }
  return lines.length === 0 ? "" : (lines[turn % lines.length] ?? []).map(isolate).join(BETWEEN);
}
