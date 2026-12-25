"use client";

import { TICKET_TEXT_MAX, type Language } from "@questify/shared";
import { useDecision } from "#src/components/inbox/use-decision.ts";
import { NoteDialog } from "#src/components/organizer/NoteDialog.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { infoTip } from "#src/ui/info.tsx";

/**
 * Passes a request on to Questify (T-312): what the team has tried goes with it, and Questify's answer reaches whoever
 * asked.
 */
export function AskQuestify({
  language,
  api,
  ticketId,
  cancel,
  done,
}: Readonly<{
  language: Language;
  api: string;
  ticketId: string;
  cancel: () => void;
  done: (says: string) => void;
}>) {
  const t = useTranslator(language);
  const { busy, decide } = useDecision(language, api, done);
  return (
    <NoteDialog
      language={language}
      title={t("liveOps.askQuestify")}
      label={t("liveOps.askTried")}
      info={infoTip(t, "liveOps.askInfo")}
      missing={t("liveOps.askMissing")}
      max={TICKET_TEXT_MAX}
      action={t("liveOps.askQuestify")}
      busy={busy}
      cancel={cancel}
      send={(note) =>
        void decide(
          { method: "POST", path: `/tickets/${ticketId}/escalate`, payload: { note } },
          t("liveOps.asked"),
        )
      }
    />
  );
}
