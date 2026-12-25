"use client";

import type { Language } from "@questify/shared";
import { useRef, useState, type ReactNode } from "react";
import { ConfirmDialog } from "#src/components/ConfirmDialog.tsx";
import { useChange, type Change } from "#src/components/organizer/use-change.ts";
import { useStage } from "#src/components/organizer/use-stage.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import type { PostResult } from "#src/lib/post-json.ts";
import { useToast } from "#src/ui/Toast.tsx";

/** One press that changes something players see, and the way back from it. */
export type LiveChange = Readonly<{
  /**
   * The call, or what makes it right before it is sent: one that sends a thing whole takes the rest of it from what the
   * server has then (`useReadNow`). Null when it cannot be made, and that is said already.
   */
  asked: Change | (() => Promise<Change | null>);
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
 * has no way back beside it. One is sent after another: the later press is about what the earlier one leaves, and only
 * the last can be taken back. Draw `dialog` once in the page.
 */
export function useLiveChange(
  language: Language,
  api: string,
): Readonly<{ apply: (wanted: LiveChange) => void; dialog: ReactNode }> {
  const t = useTranslator(language);
  const live = useStage().stage === "live";
  const { carry, change } = useChange(language, api);
  const { saved, pressed } = useToast();
  const [waiting, setWaiting] = useState<LiveChange | null>(null);
  const [busy, setBusy] = useState(false);
  const last = useRef<Promise<void>>(Promise.resolve());
  const takeBack = (opposite: Change | undefined) => {
    if (opposite !== undefined) {
      void change(opposite);
    }
  };
  const carryOut = async (
    { asked, back, settled }: LiveChange,
    isLast: () => boolean,
  ): Promise<void> => {
    const made = typeof asked === "function" ? await asked() : asked;
    const answer = made === null ? null : await carry(made);
    if (answer !== null) {
      saved(live || !isLast() ? undefined : () => takeBack(back(answer)));
    }
    settled?.(answer);
  };
  const run = (wanted: LiveChange): Promise<void> => {
    const isLast = pressed();
    last.current = last.current.catch(() => undefined).then(() => carryOut(wanted, isLast));
    return last.current;
  };
  const publish = async (wanted: LiveChange): Promise<void> => {
    setBusy(true);
    await run(wanted);
    setBusy(false);
    setWaiting(null);
  };
  return {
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
          confirm={() => void publish(waiting)}
        />
      ),
  };
}
