"use client";

import type { Language } from "@questify/shared";
import { useState } from "react";
import { useChange } from "#src/components/organizer/use-change.ts";
import { PlayedDeleteDialog } from "#src/components/quests/PlayedDialogs.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { pointsImpactOf, type PointsImpact } from "#src/lib/points-impact.ts";
import { requestJson } from "#src/lib/post-json.ts";
import { textFor, type QuestView } from "#src/lib/quests.ts";

/**
 * Deletes a quest once it was asked about. One that players have completed asks what happens to their points as well, with
 * the numbers it reaches (FR-412). `done` hears what to say after it.
 */
export function useQuestRemoval(
  language: Language,
  api: string,
  live: boolean,
  done: (says: string) => void,
) {
  const t = useTranslator(language);
  const { busy, send } = useChange(language, api);
  const { ask, dialog } = useConfirmation(language);
  const [played, setPlayed] = useState<Readonly<{ quest: QuestView; impact: PointsImpact }> | null>(
    null,
  );
  const erase = async (quest: QuestView, points?: "keep" | "remove"): Promise<void> => {
    const payload = {
      ...(live ? { confirm: true } : {}),
      ...(points === undefined ? {} : { points }),
    };
    const gone = await send({ method: "DELETE", path: `/quests/${quest.id}`, payload });
    setPlayed(null);
    if (gone !== null) {
      done(t("studio.toast.deleted"));
    }
  };
  const remove = async (quest: QuestView): Promise<void> => {
    const path = `${api}/quests/${quest.id}/impact?points=${quest.points}`;
    const impact = live ? pointsImpactOf((await requestJson("GET", path)).body) : undefined;
    if (impact !== undefined && impact.completions > 0) {
      setPlayed({ quest, impact });
      return;
    }
    ask({
      title: t("quests.deleteTitle"),
      body: t("quests.deleteBody", { name: textFor(quest.title, language) }),
      confirmLabel: t("quests.delete"),
      tone: "danger",
      run: () => erase(quest),
    });
  };
  const dialogs =
    played === null ? (
      dialog
    ) : (
      <PlayedDeleteDialog
        language={language}
        name={textFor(played.quest.title, language)}
        impact={played.impact}
        busy={busy}
        cancel={() => setPlayed(null)}
        confirm={(points) => void erase(played.quest, points)}
      />
    );
  return { remove: (quest: QuestView) => void remove(quest), dialogs };
}
