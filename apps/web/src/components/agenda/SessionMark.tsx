"use client";

import type { Language, SessionKind, TeamSession } from "@questify/shared";
import type { ReactNode } from "react";
import { useCountText } from "#src/components/analytics/use-count-words.ts";
import styles from "#src/components/agenda/agenda.module.css";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { clockAt, type Span } from "#src/lib/agenda-day.ts";
import type { PlaceNames } from "#src/lib/agenda-lanes.ts";
import { WEB_ART, type WebArtName } from "#src/lib/art-names.ts";
import { ArtImage } from "#src/ui/ArtImage.tsx";
import { ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import { Icon, type IconName } from "#src/ui/Icon.tsx";

const KIND_ART: Readonly<Record<SessionKind, WebArtName>> = {
  talk: "session-talk",
  workshop: "session-workshop",
  activity: "session-activity",
};

/** What kind of session it is, by the app's own picture of it. */
export const KindMark = ({ kind }: Readonly<{ kind: SessionKind }>) => (
  <ArtImage className={styles.kind} src={WEB_ART[KIND_ART[kind]]} width={36} height={36} />
);

/** A name in the page's language, or in the only one it has; `""` without any. */
export const nameIn = ({ ar, en }: PlaceNames, language: Language): string =>
  (language === "ar" ? (ar ?? en) : (en ?? ar)) ?? "";

export const titleIn = ({ titleAr, titleEn }: TeamSession, language: Language): string =>
  nameIn({ ar: titleAr, en: titleEn }, language);

/** From when until when, as the clock on the wall says it. */
export const Times = ({ from, to }: Span) => (
  <span className={styles.times} dir="ltr">
    {clockAt(from)}–{clockAt(to)}
  </span>
);

/** A sign with its words for whoever does not see it. */
const Sign = ({ icon, children }: Readonly<{ icon: IconName; children: ReactNode }>) => (
  <span className={styles.sign} data-icon={icon}>
    <Icon name={icon} />
    {children}
  </span>
);

/** How many have a seat, and whether the door still takes more; nothing for a session that is open to everyone. */
export function Seats({
  language,
  session,
}: Readonly<{ language: Language; session: TeamSession }>) {
  const t = useTranslator(language);
  const count = useCountText(language);
  const { access, registered, seats, registrationOpen } = session;
  if (access === "open") {
    return null;
  }
  return (
    <>
      <Sign icon="users">
        <ScreenReaderOnly>{t("sessions.page.registered")}: </ScreenReaderOnly>
        <bdi>
          {seats === null
            ? count(registered)
            : t("sessions.page.seatsOf", { registered: count(registered), seats: count(seats) })}
        </bdi>
      </Sign>
      {registrationOpen ? null : (
        <Sign icon="lock">
          <ScreenReaderOnly>{t("sessions.page.registrationClosed")}</ScreenReaderOnly>
        </Sign>
      )}
    </>
  );
}

/** Another session is in the same place at the same time: somebody should look again. */
export function Clash({
  language,
  others,
}: Readonly<{ language: Language; others: readonly TeamSession[] }>) {
  const t = useTranslator(language);
  return others.length === 0 ? null : (
    <Sign icon="alert">
      <ScreenReaderOnly>
        {others
          .map((other) => t("program.agenda.clash", { title: titleIn(other, language) }))
          .join(" ")}
      </ScreenReaderOnly>
    </Sign>
  );
}
