"use client";

import type { Language } from "@questify/shared";
import type { ReactNode } from "react";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Dialog } from "#src/ui/Dialog.tsx";

/** A question with no answer chosen for the person: its button waits until they pick one. */
export function ChoiceDialog({
  language,
  title,
  busy,
  cancel,
  label,
  danger = false,
  confirm,
  children,
}: Readonly<{
  language: Language;
  title: string;
  busy: boolean;
  cancel: () => void;
  label: string;
  danger?: boolean;
  /** Left out until an answer is chosen. */
  confirm: (() => void) | undefined;
  children: ReactNode;
}>) {
  const t = useTranslator(language);
  return (
    <Dialog
      title={title}
      busy={busy}
      cancel={cancel}
      actions={
        <>
          <Button disabled={busy} onClick={cancel}>
            {t("common.cancel")}
          </Button>
          <Button
            variant={danger ? "danger" : "primary"}
            disabled={busy || confirm === undefined}
            onClick={confirm}
          >
            {label}
          </Button>
        </>
      }
    >
      {children}
    </Dialog>
  );
}
