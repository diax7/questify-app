"use client";

import { asWritten, type AnnouncementField, type Language } from "@questify/shared";
import { DrawerPart } from "#src/components/organizer/DrawerPart.tsx";
import styles from "#src/components/run/run.module.css";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { inLanguage } from "#src/lib/announcements.ts";
import { Prose } from "#src/ui/Text.tsx";

/** Whether a message has words of its own in a language: one that reads the same in both is written in one only. */
function isWrittenIn(
  message: Readonly<Record<AnnouncementField, string>>,
  lang: Language,
): boolean {
  const title = asWritten({ ar: message.titleAr, en: message.titleEn });
  const body = asWritten({ ar: message.bodyAr, en: message.bodyEn });
  return `${title[lang]}${body[lang]}` !== "";
}

/** A message as it was written: its title and text in both languages or in the one, the dashboard's own first. */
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
    .filter(({ lang }) => isWrittenIn(message, lang))
    .toSorted((first) => (first.lang === language ? -1 : 1))
    .map(({ lang, heading }) => (
      <DrawerPart key={lang} title={heading}>
        <div className={styles.written} lang={lang} dir={lang === "ar" ? "rtl" : "ltr"}>
          <strong dir="auto">{inLanguage(message, lang).title}</strong>
          <Prose dir="auto">{inLanguage(message, lang).body}</Prose>
        </div>
      </DrawerPart>
    ));
}
