import { formatNumber, type Language } from "@questify/shared";
import styles from "#src/components/new-event/new-event.module.css";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { STEPS, type NewStep } from "#src/lib/new-event.ts";
import { Icon } from "#src/ui/Icon.tsx";

/** The three steps of a new event and which one this is. */
export function Steps({ language, step }: Readonly<{ language: Language; step: NewStep }>) {
  const t = useTranslator(language);
  const here = STEPS.indexOf(step);
  return (
    <ol className={styles.steps} aria-label={t("setup.stepsList")}>
      {STEPS.map((one, at) => (
        <li
          key={one}
          data-state={at < here ? "done" : undefined}
          aria-current={at === here ? "step" : undefined}
        >
          <span className={styles.number}>
            {at < here ? <Icon name="check" /> : formatNumber(at + 1, language)}
          </span>
          {t(`studio.new.${one}`)}
        </li>
      ))}
    </ol>
  );
}
