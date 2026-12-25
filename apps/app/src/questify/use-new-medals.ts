import type { Achievement, AchievementTier } from "@questify/shared";
import { useEffect, useState } from "react";
import { keyValueStore } from "#src/api/app-session.ts";
import { useInView, useMoment } from "#src/components/sheet-count.ts";
import { useReduceMotion } from "#src/motion/settings.ts";
import { beat } from "#src/motion/timing.ts";
import { isNewMedal, medalsOf } from "#src/questify/achievement-steps.ts";
import { noteYou, recallYou, useYou } from "#src/questify/you-memory.ts";

/** A medal that is struck onto its badge now, or was a moment ago. */
export type NewMedal = Readonly<{
  tier: AchievementTier;
  /** Only the first of several has a sound. */
  quiet: boolean;
  onLand: () => void;
}>;

const strikeOf = ({ id, tier }: Achievement): string => `${id}:${tier}`;

/**
 * What this phone has shown its player, and which of their medals are new. One that has not shown any yet shows them as
 * they are, and so does Reduce Motion.
 */
function useNews(achievements: readonly Achievement[]) {
  const you = useYou();
  const still = useReduceMotion() !== false;
  useEffect(() => void recallYou(keyValueStore), []);
  const seen = you?.medals;
  const news = seen === undefined ? [] : achievements.filter((one) => isNewMedal(one, seen));
  const asTheyAre = you !== null && (seen === undefined || (still && news.length > 0));
  useEffect(() => {
    if (asTheyAre) void noteYou(keyValueStore, { medals: medalsOf(achievements) });
  }, [asTheyAre, achievements]);
  return { seen, news: still ? [] : news };
}

/** All that was struck since the page was opened. `first` is the one whose turn it is, once somebody looks. */
function useStrikes(first: string | undefined): readonly string[] {
  const [struck, setStruck] = useState<readonly string[]>([]);
  const plays = useInView() && first !== undefined;
  useMoment(plays);
  const next = plays && !struck.includes(first) ? first : undefined;
  useEffect(() => {
    if (next === undefined) return undefined;
    const timer = setTimeout(() => setStruck((before) => [...before, next]), beat.count);
    return () => clearTimeout(timer);
  }, [next]);
  return struck;
}

/**
 * The medal that is on an achievement's badge, and the one that falls onto it (FR-708): each one that was won since its
 * player last looked is struck once, one after the other.
 */
export function useNewMedals(achievements: readonly Achievement[]) {
  const { seen, news } = useNews(achievements);
  const struck = useStrikes(news.map(strikeOf)[0]);
  return (
    achievement: Achievement,
  ): Readonly<{ tier: AchievementTier | null; news?: NewMedal }> => {
    const { id, tier } = achievement;
    const now = news.includes(achievement) ? (seen?.[id] ?? null) : tier;
    const strike = strikeOf(achievement);
    if (tier === null || !struck.includes(strike)) return { tier: now };
    const onLand = () => void noteYou(keyValueStore, { medals: { ...seen, [id]: tier } });
    return { tier: now, news: { tier, quiet: struck[0] !== strike, onLand } };
  };
}
