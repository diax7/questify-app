import { ACHIEVEMENT_TIERS, type AchievementTier } from "@questify/shared";
import { keptPerEvent } from "#src/event/kept-per-event.ts";
import type { KeyValueStore } from "#src/event/launch.ts";
import type { Medals } from "#src/questify/achievement-steps.ts";

/**
 * What this phone has shown its player about themselves (ADR-877), so a new level is celebrated once, a post of the road
 * catches light once and a medal is struck once. It is theirs alone and goes when they sign out.
 */
export const YOU_KEY = "questify.you";

/** Everything else that is kept this way belongs to one event; this is one page for all of Questify. */
const PAGE = "you";

export type YouMemory = Readonly<{
  /** The highest level that was celebrated, or the one they had when this phone met them. */
  level?: number;
  /** How far the road was lit when they last saw it. */
  post?: number;
  /** The medal they have seen on each achievement. */
  medals?: Medals;
}>;

const levelIn = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isInteger(value) && value >= 1 ? value : undefined;

const isTier = (value: unknown): value is AchievementTier =>
  ACHIEVEMENT_TIERS.some((tier) => tier === value);

const medalsIn = (value: unknown): YouMemory["medals"] =>
  typeof value === "object" && value !== null
    ? Object.fromEntries(Object.entries(value).filter(([, tier]) => isTier(tier)))
    : undefined;

const page = keptPerEvent<YouMemory>(YOU_KEY, (kept) => {
  const [level, post, medals] = [
    levelIn(kept["level"]),
    levelIn(kept["post"]),
    medalsIn(kept["medals"]),
  ];
  return {
    ...(level === undefined ? {} : { level }),
    ...(post === undefined ? {} : { post }),
    ...(medals === undefined ? {} : { medals }),
  };
});

/** Null until the phone has looked. */
export const useYou = (): YouMemory | null => page.use(PAGE);
export const emptyYou = page.empty;
export const recallYou = (store: KeyValueStore): Promise<void> => page.recall(store, PAGE);

/** Notes what they have seen now, beside what is known. */
export async function noteYou(store: KeyValueStore, seen: YouMemory): Promise<void> {
  await recallYou(store);
  await page.change(store, PAGE, seen);
}

/** Medals they won before they ever looked are news too: what they held until then is noted with the first of them. */
export async function noteFirstMedals(store: KeyValueStore, before: Medals): Promise<void> {
  await recallYou(store);
  if (page.of(PAGE)?.medals === undefined) await page.change(store, PAGE, { medals: before });
}
