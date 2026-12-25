import type { MessageKey } from "@questify/shared";
import { useEffect, useRef, useState } from "react";
import { api } from "#src/api/app-session.ts";
import { useBusy } from "#src/auth/use-sign-in.ts";
import {
  fetchCities,
  fetchInterests,
  fetchPreferences,
  savePreferences,
} from "#src/marketing/marketing-api.ts";
import {
  preferencesChanged,
  preferencesNotice,
  syncsAfterSave,
  toggleInterest,
} from "#src/marketing/marketing-flow.ts";
import { useQuestifySync } from "#src/questify/QuestifySyncProvider.tsx";
import { useRead } from "#src/questify/use-read.ts";

/** The lists, what is saved, and what a person has chosen on the page since. */
export function useInterests() {
  const { syncNow } = useQuestifySync();
  const { busy, run } = useBusy();
  const read = useRead(async () => {
    const [interests, cities, saved] = await Promise.all([
      fetchInterests(api.session),
      fetchCities(api.session),
      fetchPreferences(api.session),
    ]);
    return interests === null || cities === null || saved === null
      ? null
      : { interests, cities, saved };
  }, []);
  const [cityId, setCityId] = useState<string | null>(null);
  const [chosen, setChosen] = useState<readonly string[]>([]);
  const [notice, setNotice] = useState<MessageKey | null>(null);
  /** What this page saved last. */
  const sent = useRef<Readonly<{ cityId: string | null; interests: readonly string[] }>>(null);
  // The page is read again whenever a person comes back to it: only another answer replaces what they have chosen, and
  // not the one to their own save, after which they may have chosen on.
  const saved = read.data === null ? null : JSON.stringify(read.data.saved);
  useEffect(() => {
    if (saved === null) return;
    const before = JSON.parse(saved) as NonNullable<typeof read.data>["saved"];
    const own = sent.current;
    sent.current = null;
    if (own !== null && !preferencesChanged(before, own.cityId, own.interests)) return;
    setCityId(before.cityId);
    setChosen(before.interests);
  }, [saved]);
  const change = () => setNotice(null);
  return {
    read,
    cityId,
    chosen,
    busy,
    notice,
    changed: read.data !== null && preferencesChanged(read.data.saved, cityId, chosen),
    toggle: (id: string) => {
      change();
      setChosen((now) => toggleInterest(now, id));
    },
    live: (id: string | null) => {
      change();
      setCityId(id);
    },
    save: () =>
      void run(async () => {
        change();
        const outcome = await savePreferences(api.session, { cityId, interests: [...chosen] });
        if (outcome.kind === "saved") sent.current = { cityId, interests: chosen };
        if (syncsAfterSave(outcome)) syncNow();
        if (outcome.kind === "invalid" || outcome.kind === "saved") read.retry();
        setNotice(preferencesNotice(outcome));
      }),
  };
}

export type Interests = ReturnType<typeof useInterests>;
