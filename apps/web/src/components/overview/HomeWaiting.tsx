import type { Language } from "@questify/shared";
import styles from "#src/components/overview/overview.module.css";
import { translatorFor } from "#src/lib/language.ts";
import { ScreenReaderOnly } from "#src/ui/Feedback.tsx";

const SMALL = ["next", "last"] as const;
const NUMBERS = ["joined", "playing", "done", "low"] as const;

/** Home while its events are on the way: the large card and two small ones, in the size they will have. */
export function HomeWaiting({ language }: Readonly<{ language: Language }>) {
  return (
    <div role="status" className={styles.waits}>
      <ScreenReaderOnly>{translatorFor(language)("common.loading")}</ScreenReaderOnly>
      <div className={styles.home} aria-hidden="true">
        <div className={styles.hero}>
          <div className={styles.stage} />
          <div className={styles.panel}>
            <div className={styles.boneNumbers}>
              {NUMBERS.map((one) => (
                <span key={one} className={styles.boneNumber} />
              ))}
            </div>
            <span className={styles.boneRows} />
            <div className={styles.cardAction}>
              <span className={styles.boneButton} />
              <span className={styles.boneButton} />
            </div>
          </div>
        </div>
        <div className={styles.cards}>
          {SMALL.map((one) => (
            <div key={one} className={styles.card}>
              <div className={styles.strip} />
              <div className={styles.cardBody}>
                <span className={styles.bone} />
                <span className={styles.boneTitle} />
                <span className={styles.bone} />
                <div className={styles.news} />
                <div className={styles.cardAction}>
                  <span className={styles.boneButton} />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
