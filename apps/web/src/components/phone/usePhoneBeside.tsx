"use client";

import type { Language } from "@questify/shared";
import { useState, type ReactElement, type ReactNode } from "react";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useRoomForPhone } from "#src/lib/use-wide.ts";
import { Button } from "#src/ui/Button.tsx";
import { PhoneSheet } from "#src/ui/Drawer.tsx";
import { Icon } from "#src/ui/Icon.tsx";

/**
 * The live phone for the form of a drawer: `beside` it where there is room, and behind the button `second` where there is
 * none; `sheet` is what that button opens and stands among the drawer's children. `phone` is drawn, and reads what it
 * needs, only while it is in sight.
 */
export function usePhoneBeside(
  language: Language,
  phone: ReactElement,
): Readonly<{ beside: ReactNode; second: ReactNode; sheet: ReactNode }> {
  const t = useTranslator(language);
  const room = useRoomForPhone();
  const [open, setOpen] = useState(false);
  if (room) {
    return { beside: phone, second: null, sheet: null };
  }
  return {
    // The drawer keeps one shape at every width, so nothing typed in it starts over when the window is made narrower.
    beside: <span hidden />,
    second: (
      <Button onClick={() => setOpen(true)}>
        <Icon name="phone" />
        {t("design.phone.preview")}
      </Button>
    ),
    sheet: open ? (
      <PhoneSheet language={language} title={t("design.phone.title")} close={() => setOpen(false)}>
        {phone}
      </PhoneSheet>
    ) : null,
  };
}
