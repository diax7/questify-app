"use client";

import type { Language } from "@questify/shared";
import { useRefusal } from "#src/components/organizer/use-refusal.ts";
import { sameValue } from "#src/lib/laid-over.ts";
import { translatorFor } from "#src/lib/language.ts";
import { requestJson } from "#src/lib/post-json.ts";
import { useToast } from "#src/ui/Toast.tsx";

/** What a page knows of something that is saved, and how it learns more. */
export type Source<All> = Readonly<{
  path: string;
  read: (body: unknown) => All | undefined;
  known: All;
  /** Brings the page up to date once somebody else has changed it. */
  renew: (now: All) => Promise<void> | void;
}>;

/**
 * What these pages change is sent whole or can't be taken back, and a page is as old as its opening. So what a form or a
 * question was made from (`part`) is read again right before it is sent. When that is another by now nothing is sent:
 * it is said, and the page shows what holds, with what was typed over it (`useDraft`). The next press sends what stands
 * there then. Resolves to what holds now, or null when nothing is to be sent, for a reason that has been said.
 */
export function useUnchanged(
  language: Language,
): <All>(source: Source<All>, part: (all: All) => unknown) => Promise<All | null> {
  const refuse = useRefusal(language);
  const { failed } = useToast();
  return async ({ path, read, known, renew }, part) => {
    const answer = await requestJson("GET", path);
    const now = answer.ok ? read(answer.body) : undefined;
    if (now === undefined) {
      refuse(answer);
      return null;
    }
    if (sameValue(part(known), part(now))) {
      return now;
    }
    failed(translatorFor(language)("hq.changedMeanwhile"));
    await renew(now);
    return null;
  };
}
