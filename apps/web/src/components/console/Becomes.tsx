import { formatNumber, type Language } from "@questify/shared";
import { Fragment, type ReactNode } from "react";
import styles from "#src/components/console/becomes.module.css";
import type { Becoming, Step } from "#src/lib/console-becoming.ts";
import { translatorFor } from "#src/lib/language.ts";
import { ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import { Icon } from "#src/ui/Icon.tsx";

type Speaks = Readonly<{ language: Language }>;

/** How many changes are named one by one; the button under them has to stay in sight. */
const NAMED = 3;

/** "Level 12 · Horizon frame → Gem collector": the arrow points the way the page reads. */
function Line({ language, what, step }: Speaks & Readonly<{ what?: string; step: Step }>) {
  return (
    <p className={styles.line}>
      {what === undefined ? null : (
        <>
          <bdi>{what}</bdi>
          {" · "}
        </>
      )}
      {step.from === undefined ? null : (
        <>
          <bdi className={styles.was}>{step.from}</bdi>{" "}
          <span className={styles.arrow}>
            <Icon name="next" mirror />
            <ScreenReaderOnly>{translatorFor(language)("hq.becomes.then")}</ScreenReaderOnly>
          </span>{" "}
        </>
      )}
      <bdi className={styles.will}>{step.to}</bdi>
    </p>
  );
}

/**
 * The `outcome` of a `FormDrawer` or a `SaveBar`: what becomes what, and under it whom that reaches, as the server does it.
 * Changes that reach the same players say so once. Null while there is none: then the button has nothing to announce.
 */
export function becomes(
  language: Language,
  changes: readonly Becoming[],
  /** How many more the same save sends, from other drawers of the page. */
  more = 0,
): ReactNode {
  const named = changes.slice(0, NAMED);
  const others = changes.length - named.length + more;
  if (named.length + others === 0) {
    return null;
  }
  return (
    <div className={styles.becomes}>
      {named.map(({ what, steps, reach }, at) => (
        <Fragment key={at}>
          {steps.map((step, place) => (
            <Line
              key={place}
              language={language}
              {...(what === undefined || place > 0 ? {} : { what })}
              step={step}
            />
          ))}
          {reach === undefined || reach === named[at + 1]?.reach ? null : (
            <p className={styles.reach}>{reach}</p>
          )}
        </Fragment>
      ))}
      {others === 0 ? null : (
        <p className={styles.reach}>
          {translatorFor(language)("hq.becomes.others", { count: formatNumber(others, language) })}
        </p>
      )}
    </div>
  );
}
