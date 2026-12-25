"use client";

import type { Language } from "@questify/shared";
import { translatorFor } from "#src/lib/language.ts";
import { Button } from "#src/ui/Button.tsx";
import { Notice } from "#src/ui/Feedback.tsx";

/**
 * A smaller part of the page that could not be read, in one line. The picture of a failure belongs to the page's main
 * part: two of them on one screen would say the same thing twice (R28).
 */
export function NotLoaded({
  language,
  what,
  retry,
}: Readonly<{
  language: Language;
  /** The name of that part, where nothing else on the page says it. */
  what?: string;
  retry: () => void;
}>) {
  const t = translatorFor(language);
  return (
    <Notice tone="warning" role="status">
      {what === undefined ? null : `${what} · `}
      {t("state.failed")}{" "}
      <Button size="sm" onClick={retry}>
        {t("common.retry")}
      </Button>
    </Notice>
  );
}
