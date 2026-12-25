import { joinLink, type Language } from "@questify/shared";
import { Picture, QrSquare, sized } from "#src/components/VenueStage.tsx";
import type { Translate } from "#src/lib/language.ts";
import styles from "#src/components/scenes.module.css";

/**
 * How to join (ADR-855): one large code to scan, and the event's code for people who type it. `typed` is that code, or
 * null in an event where people cannot join by typing it.
 */
export function JoinScene({
  code,
  typed,
  language,
  t,
}: Readonly<{ code: string; typed: string | null; language: Language; t: Translate }>) {
  return (
    <div className={styles.join}>
      <div className={styles.joinCard}>
        <QrSquare text={joinLink(code, language)} label={t("venue.join")} />
      </div>
      <div className={styles.joinWords}>
        <Picture name="guide-point" className={styles.joinGuide} />
        <p className={styles.joinTitle}>{t("venue.join")}</p>
        {typed === null ? null : (
          <p className={styles.joinCode} style={sized(typed)} dir="ltr" lang="en">
            {typed}
          </p>
        )}
      </div>
    </div>
  );
}
