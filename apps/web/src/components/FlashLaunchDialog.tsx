"use client";

import type { Language } from "@questify/shared";
import { useState } from "react";
import { NumberBox } from "#src/components/organizer/NumberBox.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { FLASH_DEFAULT_MINUTES, flashMinutesValid } from "#src/lib/flash.ts";
import { Button } from "#src/ui/Button.tsx";
import { Field } from "#src/ui/Field.tsx";
import { Dialog } from "#src/ui/Dialog.tsx";

/**
 * Launch's confirmation (T-307): what happens, the minutes (1 to 1,440, starting at 15), Cancel and Launch now. Escape
 * cancels; the heading takes focus when it opens.
 */
export function FlashLaunchDialog({
  language,
  busy,
  cancel,
  confirm,
}: Readonly<{
  language: Language;
  busy: boolean;
  cancel: () => void;
  confirm: (minutes: number) => void;
}>) {
  const t = useTranslator(language);
  const [minutes, setMinutes] = useState(FLASH_DEFAULT_MINUTES);
  const valid = flashMinutesValid(minutes);
  return (
    <Dialog
      titleId="flash-title"
      describedById="flash-body"
      title={t("quests.flash.launchTitle")}
      busy={busy}
      cancel={cancel}
      actions={
        <>
          <Button variant="secondary" disabled={busy} onClick={cancel}>
            {t("common.cancel")}
          </Button>
          <Button variant="primary" disabled={busy || !valid} onClick={() => confirm(minutes)}>
            {t("quests.flash.launch")}
          </Button>
        </>
      }
    >
      <p id="flash-body">{t("quests.flash.launchBody")}</p>
      <Field label={t("quests.flash.minutes")}>
        <NumberBox
          dir="ltr"
          value={minutes}
          disabled={busy}
          aria-invalid={!valid}
          change={setMinutes}
        />
      </Field>
    </Dialog>
  );
}
