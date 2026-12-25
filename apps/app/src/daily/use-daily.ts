import type { OwnDaily } from "@questify/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "#src/api/app-session.ts";
import { useFresh, usePull, type Pull } from "#src/api/use-fresh.ts";
import { usePlayer } from "#src/auth/player.tsx";
import { fetchOwnDaily } from "#src/daily/daily-api.ts";
import { nextAt } from "#src/daily/daily-lines.ts";
import { useClock } from "#src/event/use-clock.ts";
import { beat } from "#src/motion/timing.ts";
import type { LevelUp, QuestifyLevel } from "#src/questify/level.ts";
import { useQuestifySync } from "#src/questify/QuestifySyncProvider.tsx";

export type DailyRead = Pull &
  Readonly<{
    daily: OwnDaily | null;
    /** The latest read failed: say so with a retry, never show it as "no games". */
    failed: boolean;
    /** Reads again; resolves when the answer has been taken in. */
    load: () => Promise<void>;
    /** Writes a move's reply into the games held, and drops any read that began before it. */
    update: (change: (current: OwnDaily) => OwnDaily) => void;
  }>;

/** Whether the time of a game on the page is over: the next one is open by now. */
const isPast = ({ challenge, word }: OwnDaily, now: number): boolean =>
  [challenge, word].some((game) => game !== null && now >= nextAt(game.period).getTime());

/**
 * The player's two games. They are read whenever the page is looked at (`useFresh`), on a pull, and when the next game
 * opens while the last one is still on the page. An answer that arrives after a newer read or a move is dropped.
 */
export function useOwnDaily(): DailyRead {
  const [daily, setDaily] = useState<OwnDaily | null>(null);
  const [failed, setFailed] = useState(false);
  const newest = useRef(0);
  const load = useCallback(async () => {
    newest.current += 1;
    const mine = newest.current;
    const next = await fetchOwnDaily(api.session);
    if (mine !== newest.current) return;
    setFailed(next === null);
    if (next !== null) setDaily(next);
  }, []);
  const again = useFresh(load);
  const now = useClock();
  const past = daily !== null && isPast(daily, now);
  useEffect(() => {
    if (past) void again();
  }, [past, again]);
  const update = useCallback((change: (current: OwnDaily) => OwnDaily) => {
    newest.current += 1;
    setDaily((current) => (current === null ? current : change(current)));
  }, []);
  return { daily, failed, load, update, ...usePull(again) };
}

/**
 * What a finishing move sets going: the profile read again (XP, level, streak) and a sync, which pays the items of a
 * level crossed and any streak milestone (ADR-309). The level-up card waits for `useCelebrateWhen`.
 */
export function useAfterFinish(): () => void {
  const { reload } = usePlayer();
  const { syncNow } = useQuestifySync();
  return useCallback(() => {
    void reload();
    syncNow();
  }, [reload, syncNow]);
}

/**
 * Shows the level-up card for a level a finish reached, but only once `ready` (the last reveal or marks have been seen:
 * the player moved on, or the result card is up) and after `delayMs`. When the screen is left first, or the next `game`
 * takes its place, it is shown at once, so a level reached is never lost.
 */
function useCelebrateWhen(
  levelUp: LevelUp | null,
  { game, ready, delayMs }: Readonly<{ game: string; ready: boolean; delayMs: number }>,
): void {
  const { celebrate } = useQuestifySync();
  const pending = useRef<LevelUp | null>(null);
  useEffect(() => {
    pending.current = levelUp;
  }, [levelUp]);
  const show = useCallback(() => {
    const next = pending.current;
    pending.current = null;
    if (next !== null) celebrate(next);
  }, [celebrate]);
  useEffect(() => {
    if (levelUp === null || !ready) return;
    const timer = setTimeout(show, delayMs);
    return () => clearTimeout(timer);
  }, [levelUp, ready, delayMs, show]);
  // Leaving the screen or the game first shows what is still pending.
  useEffect(() => show, [show, game]);
}

export type Ending = Readonly<{
  /** The game ended on this page, before the player's eyes. One that was over before is simply shown. */
  fresh: boolean;
  /** The player's level: as it was until the XP has landed, then as it is. */
  level: QuestifyLevel | undefined;
  landed: boolean;
  /** The XP has reached the crest. */
  land: () => void;
}>;

/** The player's level now, and as it was before the game ended: the profile is read again long before the XP lands. */
function useLevels(over: boolean) {
  const { state } = usePlayer();
  const level = state.status === "signed_in" ? state.me?.questify : undefined;
  const before = useRef(level);
  if (!over) before.current = level;
  return { level, before: before.current };
}

/** What this page has seen of a game's end: whether it was `over` when it came, and whether its XP has landed. */
const firstSeen = (game: string, over: boolean) => ({ game, over, landed: false });

/**
 * What the end of a game sets going, one after the other: its XP lands on the crest, the level grows by it, and a level
 * that was reached has its card. `game` tells one from the next, which may come while the page stands open and has an end
 * of its own; `levelUp` is what the last move's answer said.
 */
export function useEnding(game: string, over: boolean, levelUp: LevelUp | null): Ending {
  const { level, before } = useLevels(over);
  const [held, setSeen] = useState(() => firstSeen(game, over));
  const seen = held.game === game ? held : firstSeen(game, over);
  if (seen !== held) setSeen(seen);
  const { landed } = seen;
  const fresh = over && !seen.over;
  useCelebrateWhen(levelUp, { game, ready: fresh && landed, delayMs: beat.turn });
  return {
    fresh,
    level: fresh && !landed ? before : level,
    landed,
    land: useCallback(() => setSeen((now) => ({ ...now, landed: true })), []),
  };
}
