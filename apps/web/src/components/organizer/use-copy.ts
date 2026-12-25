"use client";

import type { Language } from "@questify/shared";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useToast } from "#src/ui/Toast.tsx";

/** Puts a text on the clipboard and says so; a browser that does not let it is said as well. */
export function useCopy(language: Language): (text: string) => Promise<void> {
  const t = useTranslator(language);
  const { say, failed } = useToast();
  return async (text) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      failed(t("liveOps.copyFailed"));
      return;
    }
    say(t("studio.toast.copied"));
  };
}
