"use client";

import type { Language } from "@questify/shared";
import { ReasonDialog } from "#src/components/console/ActionDialog.tsx";
import { useChange } from "#src/components/organizer/use-change.ts";
import { endStaffSessionsPath } from "#src/lib/console-platform.ts";
import { isolate, translatorFor } from "#src/lib/language.ts";
import { infoTip } from "#src/ui/info.tsx";

/** Whose sessions end: somebody in an organizer's team, or another admin. */
export type SignedIn = Readonly<{ staffUserId: string; email: string }>;

/**
 * Ends every session of one staff account at once (T-810c, FR-141, ADR-713). The API refuses the caller's own account.
 * It does not stop somebody who knows the password, which the rule beside the sentence says (RUNBOOK).
 */
export function EndSessionsDialog({
  language,
  who: { staffUserId, email },
  close,
  done,
}: Readonly<{
  language: Language;
  who: SignedIn;
  close: () => void;
  done: (says: string) => void;
}>) {
  const t = translatorFor(language);
  const { busy, send } = useChange(language, "");
  const end = async (reason: string) => {
    const answer = await send({
      method: "POST",
      path: endStaffSessionsPath(staffUserId),
      payload: { reason },
    });
    if (answer !== null) {
      done(t("console.staffSessions.ended", { email: isolate(email) }));
    }
  };
  return (
    <ReasonDialog
      language={language}
      title={t("hq.sessions.title", { email: isolate(email) })}
      body={t("hq.sessions.body")}
      rule={infoTip(t, "console.staffSessions.passwordNote")}
      action={t("console.staffSessions.end")}
      danger
      busy={busy}
      cancel={close}
      send={(reason) => void end(reason)}
    />
  );
}
