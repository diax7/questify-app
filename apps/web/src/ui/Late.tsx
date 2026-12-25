"use client";

import type { Language } from "@questify/shared";
import { translatorFor } from "#src/lib/language.ts";
import { Button } from "#src/ui/Button.tsx";
import { Notice } from "#src/ui/Feedback.tsx";

/**
 * Over an answer that should be newer by now: the page asked again by itself and nothing came. What was read last stays
 * under it, and this says how old that is. `time` is a clock time (`clockIn`).
 */
export function Late({
  language,
  time,
  retry,
}: Readonly<{ language: Language; time: string; retry: () => void }>) {
  const t = translatorFor(language);
  return (
    <Notice tone="warning" role="status">
      {t("state.failed")} · {t("studio.state.updated", { time })}{" "}
      <Button size="sm" onClick={retry}>
        {t("common.retry")}
      </Button>
    </Notice>
  );
}
