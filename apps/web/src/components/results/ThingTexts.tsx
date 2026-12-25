"use client";

import type { Language } from "@questify/shared";
import type { FocusEvent } from "react";
import { TwoLanguages } from "#src/components/organizer/TwoLanguages.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import type { ThingTexts as Texts } from "#src/lib/prize-form.ts";

/** What players read about something that is handed over: its name, and a few words about it. */
export function ThingTexts({
  language,
  typed: { nameAr, nameEn, aboutAr, aboutEn },
  error,
  busy,
  leave,
  set,
}: Readonly<{
  language: Language;
  typed: Texts;
  /** What is wrong with the name. */
  error: string | undefined;
  busy: boolean;
  leave: (blur: FocusEvent) => void;
  set: (change: Partial<Texts>) => void;
}>) {
  const t = useTranslator(language);
  return (
    <>
      <TwoLanguages
        language={language}
        labels={{ ar: t("prizes.nameAr"), en: t("prizes.nameEn") }}
        texts={{ ar: nameAr, en: nameEn }}
        error={error}
        limit={120}
        disabled={busy}
        leave={leave}
        change={(lang, text) => set(lang === "ar" ? { nameAr: text } : { nameEn: text })}
      />
      <TwoLanguages
        language={language}
        labels={{ ar: t("prizes.descriptionAr"), en: t("prizes.descriptionEn") }}
        texts={{ ar: aboutAr, en: aboutEn }}
        limit={2000}
        rows={3}
        disabled={busy}
        change={(lang, text) => set(lang === "ar" ? { aboutAr: text } : { aboutEn: text })}
      />
    </>
  );
}
