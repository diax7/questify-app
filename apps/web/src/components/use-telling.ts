"use client";

import type { Language } from "@questify/shared";
import { useMemo } from "react";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { useEventZone } from "#src/components/organizer/use-event-zone.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import type { Telling } from "#src/lib/change-values.ts";
import { questItemsOf } from "#src/lib/quest-items.ts";
import { readTrail } from "#src/lib/quest-trail.ts";
import { textFor } from "#src/lib/quests.ts";

/** What the words of a planned change need: the event's own time, and what its stages and quest items are called. */
export function useTelling(language: Language, api: string): Telling {
  const t = useTranslator(language);
  const zone = useEventZone();
  const { state: trail } = useEventRead(`${api}/quests`, readTrail, api);
  const { state: items } = useEventRead(`${api}/quest-items`, questItemsOf, api);
  const names = useMemo(
    () =>
      new Map(
        [
          ...(trail.kind === "ready" ? trail.value.categories : []),
          ...(items.kind === "ready" ? items.value : []),
        ].map(({ id, name }) => [id, textFor(name, language)]),
      ),
    [trail, items, language],
  );
  return { t, language, zone, names };
}
