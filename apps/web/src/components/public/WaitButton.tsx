"use client";

import type { Language } from "@questify/shared";
import type { ReactNode } from "react";
import { translatorFor } from "#src/lib/language.ts";
import { formatWait } from "#src/lib/sign-in-errors.ts";
import { useWait } from "#src/lib/use-wait.ts";
import { Button, type ButtonVariant } from "#src/ui/Button.tsx";

/**
 * A button that waits with the person: while the server asks for time it counts that down, then it can be pressed. It is
 * never `disabled`, which would take the focus from whoever pressed it.
 */
export function WaitButton({
  language,
  wait,
  busy,
  variant,
  closed,
  onClick,
  children,
}: Readonly<{
  language: Language;
  /** The seconds the server asked for; null when it asked for none. */
  wait: number | null;
  busy: boolean;
  variant?: ButtonVariant;
  /** Something comes first, such as a box to tick: the button looks closed, and a press leads there. */
  closed?: (() => void) | undefined;
  /** Left out, it sends the form it stands in. */
  onClick?: () => void;
  children: ReactNode;
}>) {
  // Asking again ends the old wait, so the same number in the next answer counts from the start.
  const left = useWait(busy ? null : wait);
  const waits = left > 0 || busy;
  return (
    <Button
      type={onClick === undefined ? "submit" : "button"}
      variant={variant}
      aria-disabled={waits || closed !== undefined}
      aria-busy={busy}
      onClick={(event) => {
        // Also stops the form's Enter key, which presses this button.
        if (waits || closed !== undefined) event.preventDefault();
        if (!waits) (closed ?? onClick)?.();
      }}
    >
      {left > 0 ? translatorFor(language)("visit.retryIn", { time: formatWait(left) }) : children}
    </Button>
  );
}
