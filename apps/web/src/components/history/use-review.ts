"use client";

import {
  changeSetAppliedSchema,
  formatNumber,
  joinList,
  type ChangeSetApplied,
  type Language,
} from "@questify/shared";
import { useState } from "react";
import { useRefusal } from "#src/components/organizer/use-refusal.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { tally } from "#src/lib/change-sets.ts";
import type { Translate } from "#src/lib/language.ts";
import { APPLY_REQUEST_TIMEOUT_MS } from "#src/lib/post-json.ts";
import { keyedRequest, useRequestKeys, type RequestKey } from "#src/lib/use-request-key.ts";
import { useToast } from "#src/ui/Toast.tsx";

const CALL_NAMES = ["apply", "close"] as const;
type CallName = (typeof CALL_NAMES)[number];

/**
 * One apply or close of the set at `path`. The key stays until a final answer, so a click after a 502 or a timeout gets
 * the stored answer, not `busy`. Apply and close each hold their own, so a close never replaces the key of an apply that
 * timed out; the path is in the signature, so a review that is shown another set never reuses the first set's key.
 */
export function sendReviewCall(
  keys: Readonly<Record<CallName, RequestKey>>,
  path: string,
  suffix: CallName,
  payload: object,
) {
  return keyedRequest(keys[suffix], `${suffix} ${path} ${JSON.stringify(payload)}`, {
    method: "POST",
    path: `${path}/${suffix}`,
    payload,
    options: suffix === "apply" ? { timeoutMs: APPLY_REQUEST_TIMEOUT_MS } : {},
  });
}

/** How it went, by what there is to say: "Applied: 2", or "Applied: 1, Changed since: 1". */
export const outcomeText = (
  results: ChangeSetApplied["results"],
  language: Language,
  t: Translate,
): string => {
  const counts = tally(results);
  return joinList(
    (["applied", "failed", "stale"] as const)
      .filter((state) => counts[state] > 0)
      .map(
        (state) => `${t(`changeSets.state.${state}`)}: ${formatNumber(counts[state], language)}`,
      ),
    language,
  );
};

/** The two things that can be done with a set: applying what was chosen of it, and closing it. A refusal is said here. */
export function useReview(language: Language, path: string, closed: (says: string) => void) {
  const t = useTranslator(language);
  const keys = useRequestKeys(CALL_NAMES);
  const refuse = useRefusal(language);
  const { say } = useToast();
  const [busy, setBusy] = useState(false);
  const call = async (suffix: CallName, payload: object) => {
    setBusy(true);
    const result = await sendReviewCall(keys, path, suffix, payload);
    setBusy(false);
    if (!result.ok) {
      refuse(result, "sent");
    }
    return result;
  };
  const apply = async (itemIds: readonly string[]): Promise<void> => {
    const result = await call("apply", { itemIds });
    const parsed = changeSetAppliedSchema.safeParse(result.body);
    if (result.ok && parsed.success) {
      say(outcomeText(parsed.data.results, language, t));
    }
  };
  const close = async (): Promise<void> => {
    if ((await call("close", {})).ok) {
      closed(t("changeSets.closed"));
    }
  };
  return { busy, apply, close };
}
