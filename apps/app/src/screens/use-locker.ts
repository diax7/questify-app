import type { ProfilePatch } from "@questify/shared";
import { useCallback, useEffect, useState } from "react";
import { api } from "#src/api/app-session.ts";
import type { Me } from "#src/auth/player.tsx";
import { dressed } from "#src/questify/dress.ts";
import { seeItems, wholeLocker } from "#src/questify/profile-api.ts";
import { fetchLevelRewards } from "#src/questify/questify-api.ts";
import { useRead, type Read } from "#src/questify/use-read.ts";
import { useSaveProfile } from "#src/questify/use-save-profile.ts";
import { fitted, unsavedOf } from "#src/screens/locker-draft.ts";
import {
  drafted,
  isTheirs,
  itemOf,
  patchOf,
  type Kind,
  type Locker,
  type Thing,
} from "#src/screens/locker-shelf.ts";

async function readLocker(): Promise<Locker | null> {
  const [entries, rewards] = await Promise.all([
    wholeLocker(api.session),
    fetchLevelRewards(api.session),
  ]);
  // What is theirs is enough to dress up; without the road only what waits is missing.
  return entries === null ? null : { entries, rewards };
}

/** The most the server takes at once. */
const MOST_SEEN = 100;

/** Everything on the shelves, and what was new when the player came: it keeps its tag until they leave. */
export function useLocker(): Read<Locker> & Readonly<{ fresh: ReadonlySet<string> }> {
  const read = useRead(readLocker, []);
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const { data } = read;
  useEffect(() => {
    const ids = (data?.entries ?? []).filter(({ seen }) => !seen).map(({ item }) => item.id);
    if (ids.length === 0) return;
    setFresh((known) => new Set([...known, ...ids]));
    void seeItems(api.session, ids.slice(0, MOST_SEEN));
  }, [data]);
  return { ...read, fresh };
}

/** What a player tries on: nothing is theirs to wear until it is saved, and one press takes every change back. */
export function useFitting(me: Me, locker: Locker | null) {
  const { busy, problem, saved, unsure, save, clear } = useSaveProfile();
  const [draft, setDraft] = useState<ProfilePatch>({});
  /** Something that waits, held up for a look: it is on the stage and in no draft. */
  const [held, setHeld] = useState<Thing | null>(null);
  // As long as nobody knows what the profile holds, all that is tried on can be saved.
  const toSave = (tried: ProfilePatch) => (unsure ? tried : unsavedOf(me, tried));
  const left = toSave(draft);
  const changed = Object.keys(left).length > 0;
  // What the profile holds is worn, no longer tried on, however it came there.
  useEffect(() => {
    if (!unsure) setDraft((tried) => unsavedOf(me, tried));
  }, [me, unsure]);

  const choose = (kind: Kind, thing: Thing) => {
    if (busy) return;
    clear();
    if (!isTheirs(thing)) return setHeld((now) => (now?.key === thing.key ? null : thing));
    setHeld(null);
    setDraft((now) => toSave(fitted(now, patchOf(kind, thing))));
  };

  const look = drafted(me.equipment, draft, locker?.entries ?? []);
  const holds = held === null ? null : itemOf(held);
  return {
    /** What is chosen, saved or not. */
    chosen: { name: draft.avatar ?? me.avatar, equipment: look },
    /** What stands on the stage. */
    shown: {
      name: draft.avatar ?? me.avatar,
      username: me.username,
      equipment: holds === null ? look : dressed(look, [holds]),
    },
    held,
    changed,
    busy,
    problem,
    saved,
    unsure,
    told: clear,
    /** What was only held up is put down; the bar says again what there is to save. */
    putDown: useCallback(() => setHeld(null), []),
    choose,
    undo: () => {
      setDraft({});
      clear();
    },
    save: () => {
      if (changed && !busy) void save(left);
    },
  };
}

export type Fitting = ReturnType<typeof useFitting>;
