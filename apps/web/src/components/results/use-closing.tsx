"use client";

import { joinList, type Language } from "@questify/shared";
import { useState } from "react";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useRefusal } from "#src/components/organizer/use-refusal.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { flaggedNames, type Results } from "#src/lib/prizes.ts";
import { settleGoals } from "#src/lib/settle-goals.ts";
import { errorCodeOf } from "#src/lib/sign-in-errors.ts";
import { useToast } from "#src/ui/Toast.tsx";

/** Pays the community goals that still hold the results up; it can take a minute, so the page's button says so. */
function useSettling(language: Language, api: string) {
  const t = useTranslator(language);
  const { say } = useToast();
  const refuse = useRefusal(language);
  const [paying, setPaying] = useState(false);
  const [busy, setBusy] = useState(false);
  const settle = async () => {
    setBusy(true);
    const { paid, refused } = await settleGoals(api);
    setBusy(false);
    setPaying(!paid);
    if (refused === undefined) {
      say(t(paid ? "results.settled" : "results.communityPaying"));
    } else {
      refuse(refused);
    }
  };
  return { paying, busy, settle, owes: () => setPaying(true) };
}

/**
 * How the owner closes the results: they confirm the places that stand on the screen, and before that the community goals
 * are paid if the server says that points are still owed. Both ask first. `reread` brings the places the server has now.
 */
export function useClosing(
  language: Language,
  api: string,
  results: Results | null,
  reread: () => void,
) {
  const t = useTranslator(language);
  const { say } = useToast();
  const { ask, dialog } = useConfirmation(language);
  const { paying, busy, settle, owes } = useSettling(language, api);
  const { send } = useChange(language, api, (body) => {
    switch (errorCodeOf(body)) {
      case "busy":
        say(t("office.lastAnswers"));
        return null;
      case "community_paying":
        owes();
        say(t("results.communityPaying"));
        return null;
      case "results_changed":
        reread();
        return undefined;
      default:
        return undefined;
    }
  });
  const places = results?.places ?? [];
  const flagged = flaggedNames(places, language);
  const confirm = () =>
    ask({
      title: t("results.confirmTitle"),
      body: t("results.confirmBody"),
      facts:
        flagged.length === 0 ? undefined : (
          <p>{t("results.confirmFlagged", { names: joinList(flagged, language) })}</p>
        ),
      confirmLabel: t("results.confirm"),
      run: async () => {
        const payload = { expected: places.map(({ enrollmentId }) => enrollmentId) };
        if ((await send({ method: "POST", path: "/results/confirm", payload })) !== null) {
          say(t("results.confirmed"));
        }
      },
    });
  const pay = () =>
    ask({
      title: t("results.settleTitle"),
      body: t("results.settleBody"),
      confirmLabel: t("results.settleNow"),
      // The question goes at once: the page's button shows that it runs.
      run: () => void settle(),
    });
  return { confirm, pay, paying, settling: busy, dialog };
}
