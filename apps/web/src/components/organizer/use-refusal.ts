"use client";

import type { Language } from "@questify/shared";
import { useCallback, useEffect, useRef } from "react";
import { useTranslator } from "#src/components/TermsScope.tsx";
import type { Translate } from "#src/lib/language.ts";
import type { PostResult } from "#src/lib/post-json.ts";
import { saysMovedOn } from "#src/lib/read-only.ts";
import { saysEnded } from "#src/lib/session-ended.ts";
import { describeProblem, errorCodeOf } from "#src/lib/sign-in-errors.ts";
import { useRefresh } from "#src/lib/use-refresh.ts";
import { useToast } from "#src/ui/Toast.tsx";

/**
 * A form's own words for the API's refusal: a text to say in place of the API's, null when the form shows it itself
 * (under the field it is about), undefined for a refusal it has no words for.
 */
export type OwnWords = (body: unknown) => string | null | undefined;

/** What the page says about a refusal; null when somebody else says it: the shell, or the form under its field. */
function wordsFor(
  { status = 0, body }: PostResult,
  {
    sent,
    own,
    language,
    t,
  }: Readonly<{
    sent: "sent" | undefined;
    own: OwnWords | undefined;
    language: Language;
    t: Translate;
  }>,
): string | null {
  if (saysEnded(status, body)) {
    return null;
  }
  if (sent !== undefined && errorCodeOf(body) === undefined) {
    return t("liveOps.noAnswer");
  }
  const says = own?.(body);
  return says === undefined ? describeProblem(body, language, t).text : says;
}

/**
 * Says why the API refused, in the page's one message. A sign-in that has ended is the shell's to say. `sent` marks a
 * change that carries a request key: without any answer it may have gone through, and pressing again is safe. When the
 * event has moved on (it was suspended or has started just now), what stands around the page is read again, so that the
 * page stops offering what is refused, or asks first.
 */
export function useRefusal(
  language: Language,
  own?: OwnWords,
): (result: PostResult, sent?: "sent") => void {
  const t = useTranslator(language);
  const { failed } = useToast();
  const { refresh } = useRefresh();
  const words = useRef(own);
  useEffect(() => {
    words.current = own;
  });
  return useCallback(
    (result: PostResult, sent?: "sent") => {
      if (saysMovedOn(errorCodeOf(result.body))) {
        refresh();
      }
      const says = wordsFor(result, { sent, own: words.current, language, t });
      if (says !== null) {
        failed(says);
      }
    },
    [language, t, failed, refresh],
  );
}
