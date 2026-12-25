"use client";

import { formatNumber, type Language } from "@questify/shared";
import { Answer } from "#src/components/console/Answer.tsx";
import styles from "#src/components/console/numbers.module.css";
import { NUMBERS_API, readPlatformNumbers, topicsOf } from "#src/lib/console-platform.ts";
import { translatorFor } from "#src/lib/language.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Stack, SubHeading } from "#src/ui/Section.tsx";

/** The numbers move slowly: they are read again every minute while the page is looked at. */
const EVERY_MS = 60_000;

/** How big the platform is (T-709, FR-1419): five topics, one row each. Counts only; nothing yet is a zero. */
export function NumbersPage({ language }: Readonly<{ language: Language }>) {
  const t = translatorFor(language);
  const read = useConsoleRead(NUMBERS_API, readPlatformNumbers, EVERY_MS);
  return (
    <Stack>
      <PageHeader title={t("console.numbers.title")} />
      <Answer language={language} read={read} shape="figures">
        {(numbers) => (
          <div className={styles.board}>
            {topicsOf(numbers).map(({ topic, figures }) => (
              <section key={topic} aria-label={t(topic)} className={styles.topic}>
                <SubHeading as="h2">{t(topic)}</SubHeading>
                <dl className={styles.figures}>
                  {figures.map(([name, value]) => (
                    <div key={name} className={styles.figure} data-none={value === 0 || undefined}>
                      <dt>{t(name)}</dt>
                      <dd>{formatNumber(value, language)}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
          </div>
        )}
      </Answer>
    </Stack>
  );
}
