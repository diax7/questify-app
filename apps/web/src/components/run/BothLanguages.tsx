"use client";

import type { AnnouncementField, Language } from "@questify/shared";
import { DrawerPart } from "#src/components/organizer/DrawerPart.tsx";
import styles from "#src/components/run/run.module.css";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { inLanguage } from "#src/lib/announcements.ts";
import { Prose } from "#src/ui/Text.tsx";

/** A message as it was written: its title and text in both languages, the dashboard's own first. */
export function BothLanguages({
  language,
  message,
}: Readonly<{ language: Language; message: Readonly<Record<AnnouncementField, string>> }>) {
  const t = useTranslator(language);
  const written = [
    { lang: "ar", heading: t("announcements.page.previewAr") },
    { lang: "en", heading: t("announcements.page.previewEn") },
  ] as const;
  return written
    .toSorted((first) => (first.lang === language ? -1 : 1))
    .map(({ lang, heading }) => (
      <DrawerPart key={lang} title={heading}>
        <div className={styles.written} lang={lang} dir={lang === "ar" ? "rtl" : "ltr"}>
          <strong>{inLanguage(message, lang).title}</strong>
          <Prose>{inLanguage(message, lang).body}</Prose>
        </div>
      </DrawerPart>
    ));
}
