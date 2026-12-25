"use client";

import type { Language } from "@questify/shared";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Icon } from "#src/ui/Icon.tsx";

/** The way to put people on the guest list. */
export function AddGuests({ language, add }: Readonly<{ language: Language; add: () => void }>) {
  const t = useTranslator(language);
  return (
    <Button changes size="sm" onClick={add}>
      <Icon name="userPlus" />
      {t("studio.do.guests")}
    </Button>
  );
}
