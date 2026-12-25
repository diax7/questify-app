import type { ProfilePatch } from "@questify/shared";

/** A change of the profile that a player asked for. What comes of it can be late: they may have gone, or want something else. */
export type Wish = Readonly<{ by: string | undefined; change: ProfilePatch }>;

/** For each place of the look, and for the name, what was asked for last. */
const newest = new Map<string, Wish>();

/** A starter portrait and an earned character stand in the same place. */
const placeOf = (key: string): string => (key === "avatar" ? "characterId" : key);

export function wishFor(by: string | undefined, change: ProfilePatch): Wish {
  const wish = { by, change };
  for (const key of Object.keys(change)) newest.set(placeOf(key), wish);
  return wish;
}

/** What of it the player who is here now still wants: nothing that something newer has taken the place of. */
export function stillWished(wish: Wish, by: string | undefined): ProfilePatch {
  if (by !== wish.by) return {};
  const isWished = ([key]: [string, unknown]) => newest.get(placeOf(key)) === wish;
  return Object.fromEntries(Object.entries(wish.change).filter(isWished));
}
