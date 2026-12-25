"use client";

import {
  announcementPushBody,
  asWritten,
  inBothLanguages,
  type AnnouncementBody,
  type Language,
} from "@questify/shared";
import { DrawerPart } from "#src/components/organizer/DrawerPart.tsx";
import styles from "#src/components/run/run.module.css";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { cleanTexts, inLanguage } from "#src/lib/announcements.ts";
import { otherLanguage } from "#src/lib/language.ts";
import { SITE_ICONS } from "#src/lib/site-icons.ts";

type Push = Readonly<{ lang: Language; title: string; body: string }>;

/**
 * What a phone in each language shows, the dashboard's own first. A message that reads the same in both is written in one
 * language only: it stands here once, in that one.
 */
function pushesOf(draft: AnnouncementBody, language: Language): readonly Push[] {
  const texts = inBothLanguages(cleanTexts(draft));
  const [own, other] = [language, otherLanguage(language)].map((lang) => {
    const { title, body } = inLanguage(texts, lang);
    return { lang, title, body: announcementPushBody(body) };
  }) as [Push, Push];
  if (`${own.title}${own.body}` === "") {
    return [];
  }
  if (own.title !== other.title || own.body !== other.body) {
    return [own, other];
  }
  const words = own.title || own.body;
  return [asWritten({ ar: words, en: words })[language] === "" ? other : own];
}

/** The announcement as a phone shows it when it arrives: the text cut where the notification cuts it. */
export function AnnouncementPreview({
  language,
  draft,
}: Readonly<{ language: Language; draft: AnnouncementBody }>) {
  const t = useTranslator(language);
  const written = pushesOf(draft, language);
  if (written.length === 0) {
    return null;
  }
  return (
    <DrawerPart title={t("announcements.page.preview")}>
      <div className={styles.pushes}>
        {written.map(({ lang, title, body }) => (
          <div key={lang} className={styles.push} lang={lang} dir={lang === "ar" ? "rtl" : "ltr"}>
            <img src={SITE_ICONS.bookmark} alt="" width={36} height={36} />
            <div>
              <strong dir="auto">{title}</strong>
              <p dir="auto">{body}</p>
            </div>
          </div>
        ))}
      </div>
    </DrawerPart>
  );
}
