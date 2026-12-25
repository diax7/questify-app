"use client";

import type { Language } from "@questify/shared";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { boostsOf, type Boost } from "#src/lib/boosts.ts";
import { textFor } from "#src/lib/quests.ts";

/** What a running boost has paid moves with every quest that is finished. */
const EVERY_MS = 30_000;

/** The event's double points, read again after every change made here and every half minute. */
export const useBoosts = (api: string) => useEventRead(`${api}/boosts`, boostsOf, api, EVERY_MS);

/** Stops a boost that runs: it asks first, because nothing starts the same one again. */
export function useStopBoost(language: Language, api: string) {
  const t = useTranslator(language);
  const { busy, change } = useChange(language, api);
  const { ask, dialog } = useConfirmation(language);
  const stop = (boost: Boost) =>
    ask({
      title: t("liveOps.stopBoostTitle"),
      body: textFor(boost.category, language),
      confirmLabel: t("boosts.page.stop"),
      tone: "danger",
      run: () =>
        change(
          { method: "POST", path: `/boosts/${boost.id}/end`, payload: {} },
          t("boosts.page.stopped"),
        ),
    });
  return { busy, stop, dialog };
}

/** Deletes a boost that has not started: it asks first, and `done` hears what to say once it is gone. */
export function useDeleteBoost(language: Language, api: string, done: (says: string) => void) {
  const t = useTranslator(language);
  const { busy, send } = useChange(language, api);
  const { ask, dialog } = useConfirmation(language);
  const remove = (boost: Boost) =>
    ask({
      title: t("liveOps.deleteBoostTitle"),
      body: textFor(boost.category, language),
      confirmLabel: t("boosts.page.delete"),
      tone: "danger",
      run: async () => {
        if ((await send({ method: "DELETE", path: `/boosts/${boost.id}` })) !== null) {
          done(t("boosts.page.deleted"));
        }
      },
    });
  return { busy, remove, dialog };
}
