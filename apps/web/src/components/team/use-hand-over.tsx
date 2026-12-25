"use client";

import type { Language } from "@questify/shared";
import { useEffect, useRef, useState } from "react";
import { useFreshChange } from "#src/components/organizer/use-fresh-change.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { isolate } from "#src/lib/language.ts";

/**
 * Gives the organizer to somebody else (FR-1723): it asks first, then sends them the owner's invite. `done` hears what
 * to say once the invite is out and nothing counts as unsaved any more. Draw `dialogs` once.
 */
export function useHandOver(language: Language, api: string, done: (says: string) => void) {
  const t = useTranslator(language);
  const { ask, dialog: question } = useConfirmation(language);
  const { busy, make, dialog: code } = useFreshChange(language, api);
  const [sent, setSent] = useState(0);
  const tell = useRef(done);
  useEffect(() => {
    tell.current = done;
  });
  useEffect(() => {
    if (sent > 0) {
      tell.current(t("staff.inviteSent"));
    }
  }, [sent, t]);
  const handOver = (email: string) => {
    const payload = { email, lang: language };
    ask({
      title: t("staff.transfer.title", { email: isolate(email) }),
      body: t("staff.transfer.body", { email: isolate(email) }),
      confirmLabel: t("staff.sendOwnerInvite"),
      run: () =>
        make({ method: "POST", path: "/ownership", payload }, () => setSent((times) => times + 1)),
    });
  };
  const dialogs = (
    <>
      {question}
      {code}
    </>
  );
  return { busy, sent: sent > 0, handOver, dialogs };
}
