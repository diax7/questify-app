"use client";

import type { Language } from "@questify/shared";
import type { ReactNode } from "react";
import { translatorFor } from "#src/lib/language.ts";
import { useOnline } from "#src/lib/use-online.ts";
import { Button } from "#src/ui/Button.tsx";
import { StateView } from "#src/ui/StateView.tsx";

/**
 * A read that did not work, in the place of what it would have shown; the page's header and tabs stay. It says "No
 * connection" when the browser has none, and offers the same way out: try again.
 */
export function Failed({
  language,
  retry,
  busy = false,
  size = "section",
  second,
}: Readonly<{
  language: Language;
  retry: () => void;
  busy?: boolean;
  size?: "page" | "section";
  /** Another way out, beside trying again. */
  second?: ReactNode;
}>) {
  const t = translatorFor(language);
  const online = useOnline();
  return (
    <StateView
      alert
      size={size}
      art={online ? "guide-repair" : "guide-offline"}
      title={t(online ? "state.failed" : "state.offline")}
      action={
        // Never `disabled`: that would take the focus from whoever pressed it.
        <Button
          variant="primary"
          aria-disabled={busy}
          aria-busy={busy}
          onClick={() => (busy ? undefined : retry())}
        >
          {t("common.retry")}
        </Button>
      }
      second={second}
    />
  );
}
