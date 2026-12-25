"use client";

import {
  announcementPushBody,
  cleanAnnouncementText,
  type AnnouncementBody,
  type Language,
} from "@questify/shared";
import { DrawerPart } from "#src/components/organizer/DrawerPart.tsx";
import styles from "#src/components/run/run.module.css";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { announcementOrder } from "#src/lib/announcements.ts";
import { SITE_ICONS } from "#src/lib/site-icons.ts";

/**
 * The announcement as a phone shows it when it arrives, once for each language something is written in: the text cut where
 * the notification cuts it.
 */
export function AnnouncementPreview({
  language,
  draft,
}: Readonly<{ language: Language; draft: AnnouncementBody }>) {
  const t = useTranslator(language);
  const written = announcementOrder(language)
    .map(([titleField, bodyField]) => ({
      lang: titleField === "titleAr" ? ("ar" as const) : ("en" as const),
      title: cleanAnnouncementText(draft[titleField]),
      body: announcementPushBody(cleanAnnouncementText(draft[bodyField])),
    }))
    .filter(({ title, body }) => title !== "" || body !== "");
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
              <strong>{title}</strong>
              <p>{body}</p>
            </div>
          </div>
        ))}
      </div>
    </DrawerPart>
  );
}
