"use client";

import type { Language } from "@questify/shared";
import { useCallback, useEffect, useRef } from "react";
import { useTranslator } from "#src/components/TermsScope.tsx";
import type { PostResult } from "#src/lib/post-json.ts";
import { saysEnded } from "#src/lib/session-ended.ts";
import { describeProblem, errorCodeOf } from "#src/lib/sign-in-errors.ts";
import { useToast } from "#src/ui/Toast.tsx";

/**
 * A form's own words for the API's refusal: a text to say in place of the API's, null when the form shows it itself
 * (under the field it is about), undefined for a refusal it has no words for.
 */
export type OwnWords = (body: unknown) => string | null | undefined;

/**
 * Says why the API refused, in the page's one message. A sign-in that has ended is the shell's to say. `sent` marks a
 * change that carries a request key: without any answer it may have gone through, and pressing again is safe.
 */
export function useRefusal(
  language: Language,
  own?: OwnWords,
): (result: PostResult, sent?: "sent") => void {
  const t = useTranslator(language);
  const { failed } = useToast();
  const words = useRef(own);
  useEffect(() => {
    words.current = own;
  });
  return useCallback(
    (result: PostResult, sent?: "sent") => {
      if (saysEnded(result.status ?? 0, result.body)) {
        return;
      }
      if (sent !== undefined && errorCodeOf(result.body) === undefined) {
        failed(t("liveOps.noAnswer"));
        return;
      }
      const says = words.current?.(result.body);
      if (says !== null) {
        failed(says ?? describeProblem(result.body, language, t).text);
      }
    },
    [language, t, failed],
  );
}
