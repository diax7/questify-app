import type { ProfileItem } from "@questify/shared";
import { useSegments } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, keyValueStore } from "#src/api/app-session.ts";
import type { Me } from "#src/auth/player.tsx";
import { useCalm } from "#src/components/sheet-count.ts";
import { beat } from "#src/motion/timing.ts";
import type { LevelUp } from "#src/questify/level.ts";
import { fetchLevelRewards } from "#src/questify/questify-api.ts";
import { noteYou, recallYou, useYou } from "#src/questify/you-memory.ts";

/** A new level that waits for its moment. */
type Waiting = Readonly<{
  reached: LevelUp;
  /** The page it was reached on says that this is the moment. Without its word it waits for a tab. */
  here: boolean;
}>;

/** Two levels reached before anybody could celebrate are one party: the higher one, with everything both gave. */
export function together(waiting: Waiting | null, next: Waiting): Waiting {
  if (waiting === null) return next;
  const [lower, higher] = [waiting.reached, next.reached].sort((one, two) => one.level - two.level);
  const items = [...(lower?.items ?? []), ...(higher?.items ?? [])];
  return {
    reached: {
      ...(higher ?? next.reached),
      items: items.filter(({ id }, at) => items.findIndex((other) => other.id === id) === at),
    },
    here: waiting.here || next.here,
  };
}

/** The first page of Questify or of an event: nobody types there, scans or is asked something. */
export const isTab = ([first, ...rest]: readonly string[]): boolean =>
  (first === "(questify)" || (first === "event" && rest.includes("(tabs)"))) &&
  rest.at(-1) !== "scan";

/** What the levels after `told`, up to this one, gave the player. Nothing where it cannot be read: the level counts. */
async function itemsUpTo(level: number, told: number): Promise<readonly ProfileItem[]> {
  const road = (await fetchLevelRewards(api.session))?.levels ?? [];
  return road.flatMap((post) =>
    post.level > told && post.level <= level && post.owned && post.item !== null ? [post.item] : [],
  );
}

type Tell = (waiting: Waiting) => void;

/**
 * Wherever the XP came from, the profile knows the level first. One this phone has not celebrated yet is told; when it
 * meets its player for the first time, it only notes where they stand. `told` is null until the phone has looked.
 */
function useNewLevel(me: Me | undefined, told: number | null, tell: Tell): void {
  const level = me?.questify?.level;
  const title = useRef(me?.questify?.title);
  title.current = me?.questify?.title;
  useEffect(() => {
    if (level === undefined || told === null || level <= told) return undefined;
    if (told === 0) {
      void noteYou(keyValueStore, { level });
      return undefined;
    }
    let current = true;
    void itemsUpTo(level, told).then((items) => {
      if (current && title.current !== undefined)
        tell({ reached: { level, title: title.current, items }, here: false });
    });
    return () => {
      current = false;
    };
  }, [level, told, tell]);
}

/** What waits, of this player alone: what comes after they signed out is dropped, and so is a level already told. */
function useWaiting(id: string | undefined, told: number | null) {
  const [waiting, setWaiting] = useState<Waiting | null>(null);
  const whose = useRef(id);
  whose.current = id;
  const tell = useCallback<Tell>((next) => {
    if (whose.current !== undefined) setWaiting((now) => together(now, next));
  }, []);
  const old = waiting !== null && (id === undefined || waiting.reached.level <= (told ?? 0));
  useEffect(() => {
    if (old) setWaiting(null);
  }, [old]);
  return { waiting: old ? null : waiting, tell };
}

/** What may be celebrated now: on a calm screen, and on the page it was reached on or on a tab. */
function useDue(waiting: Waiting | null): Waiting | null {
  const tab = isTab(useSegments());
  const calm = useCalm();
  return calm && (tab || waiting?.here === true) ? waiting : null;
}

/**
 * The celebration of a new level (FR-407), each level once on this phone. It never comes over anything: it waits until the
 * screen has been calm for a moment, so a lantern that is just being lit is seen first.
 */
export function useLevelUp(me: Me | undefined) {
  const id = me?.id;
  const memory = useYou();
  const told = memory === null ? null : (memory.level ?? 0);
  const { waiting, tell } = useWaiting(id, told);
  const [reached, setReached] = useState<LevelUp | null>(null);
  const due = useDue(reached === null ? waiting : null);
  useEffect(() => {
    if (id === undefined) setReached(null);
    else void recallYou(keyValueStore);
  }, [id]);
  useNewLevel(me, told, tell);
  useEffect(() => {
    if (due === null) return undefined;
    const timer = setTimeout(() => {
      setReached(due.reached);
      // Noted as it opens: whoever closes the app over it has seen it too.
      void noteYou(keyValueStore, { level: due.reached.level });
    }, beat.count);
    return () => clearTimeout(timer);
  }, [due]);
  return {
    reached,
    /** It comes in a moment: other news stands back until it has been seen. */
    soon: due !== null,
    /** The page a level was reached on has shown its own result: the celebration may come right there. */
    celebrate: useCallback((levelUp: LevelUp) => tell({ reached: levelUp, here: true }), [tell]),
    close: useCallback(() => setReached(null), []),
  };
}
