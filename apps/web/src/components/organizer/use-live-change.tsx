"use client";

import type { Language } from "@questify/shared";
import { useState, type ReactNode } from "react";
import { ConfirmDialog } from "#src/components/ConfirmDialog.tsx";
import { useChange, type Change } from "#src/components/organizer/use-change.ts";
import { useStage } from "#src/components/organizer/use-stage.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import type { PostResult } from "#src/lib/post-json.ts";
import { useToast } from "#src/ui/Toast.tsx";

/** One press that changes something players see, and the way back from it. */
export type LiveChange = Readonly<{
  asked: Change;
  /**
   * The opposite call, made of what is there when somebody takes it back, and of what the server answered; nothing when
   * this has taken it back by itself.
   */
  back: (answer: PostResult) => Change | undefined;
  /** Hears how it ended: the server's answer, or null when it was refused or not wanted after all. */
  settled?: (answer: PostResult | null) => void;
}>;

/**
 * One press, saved at once with an "Undo" beside it. While people play it asks first (ADR-891), and what was asked about
 * has no way back beside it. Draw `dialog` once in the page.
 */
export function useLiveChange(
  language: Language,
  api: string,
): Readonly<{ busy: boolean; apply: (wanted: LiveChange) => void; dialog: ReactNode }> {
  const t = useTranslator(language);
  const live = useStage().stage === "live";
  const { busy, send, change } = useChange(language, api);
  const { saved } = useToast();
  const [waiting, setWaiting] = useState<LiveChange | null>(null);
  const takeBack = (opposite: Change | undefined) => {
    if (opposite !== undefined) {
      void change(opposite);
    }
  };
  const run = async ({ asked, back, settled }: LiveChange): Promise<void> => {
    const answer = await send(asked);
    if (answer !== null) {
      saved(live ? undefined : () => takeBack(back(answer)));
    }
    settled?.(answer);
    setWaiting(null);
  };
  return {
    busy,
    apply: (wanted) => (live ? setWaiting(wanted) : void run(wanted)),
    dialog:
      waiting === null ? null : (
        <ConfirmDialog
          language={language}
          title={t("quests.liveTitle")}
          body={t("quests.liveBody")}
          confirmLabel={t("studio.save.forPlayers")}
          noteLabel={null}
          busy={busy}
          cancel={() => {
            waiting.settled?.(null);
            setWaiting(null);
          }}
          confirm={() => void run(waiting)}
        />
      ),
  };
}
