"use client";

import { templateTotals, type Language, type TemplateView } from "@questify/shared";
import type { ReactNode } from "react";
import styles from "#src/components/new-event/new-event.module.css";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { WEB_ART } from "#src/lib/art-names.ts";
import { coverOf } from "#src/lib/new-event.ts";
import { useTemplates } from "#src/lib/use-templates.ts";
import { PlaceLink } from "#src/ui/address.tsx";
import { ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import { Icon, type IconName } from "#src/ui/Icon.tsx";

/** Six cards: four templates, a copy, a blank start. */
const WAITING = ["one", "two", "three", "four", "five", "six"] as const;

function CardsWaiting({ language }: Readonly<{ language: Language }>) {
  const t = useTranslator(language);
  return (
    <div role="status">
      <ScreenReaderOnly>{t("common.loading")}</ScreenReaderOnly>
      <div className={styles.choices} aria-hidden="true">
        {WAITING.map((one) => (
          <div key={one} className={styles.waiting} />
        ))}
      </div>
    </div>
  );
}

/** What a template brings, on its card. */
function TemplateAbout({
  language,
  template,
}: Readonly<{ language: Language; template: TemplateView }>) {
  const t = useTranslator(language);
  const { quests, rewards } = templateTotals(template);
  return (
    <>
      <img
        className={styles.cover}
        src={WEB_ART[coverOf(template.key)]}
        alt=""
        width={1200}
        height={675}
      />
      <span className={styles.about}>
        <strong>{template.name[language]}</strong>
        <span>{t("studio.new.counts", { quests, rewards })}</span>
      </span>
    </>
  );
}

/** The two starts without a template. */
function PlainStart({
  href,
  icon,
  children,
}: Readonly<{ href: string; icon: IconName; children: ReactNode }>) {
  return (
    <li>
      <PlaceLink className={styles.choice} href={href}>
        <span className={styles.sign}>
          <Icon name={icon} />
        </span>
        <span className={styles.about}>
          <strong>{children}</strong>
        </span>
      </PlaceLink>
    </li>
  );
}

/**
 * The templates as cards, for the guided setup of an event that is still empty (FR-1752): a press asks first, because it
 * fills the event at once.
 */
export function TemplateCards({
  language,
  templates,
  choose,
}: Readonly<{
  language: Language;
  templates: readonly TemplateView[];
  choose: (template: TemplateView) => void;
}>) {
  return (
    <ul className={styles.choices}>
      {templates.map((template) => (
        <li key={template.key}>
          <button type="button" className={styles.choice} onClick={() => choose(template)}>
            <TemplateAbout language={language} template={template} />
          </button>
        </li>
      ))}
    </ul>
  );
}

/**
 * Step 1 of a new event (OD-22, FR-1015): what it starts from. A press on a card goes on. Templates that cannot be read
 * are left out without a word: a template is never needed to make an event.
 */
export function StartStep({
  language,
  organizerId,
  copies,
}: Readonly<{
  language: Language;
  organizerId: string;
  /** Whether there is an event to copy; null until that is known, so no card moves away from under a finger. */
  copies: boolean | null;
}>) {
  const t = useTranslator(language);
  const { templates, status } = useTemplates(organizerId);
  if (status === "loading" || copies === null) {
    return <CardsWaiting language={language} />;
  }
  const on = `/${language}/organizers/${organizerId}/events/new`;
  return (
    <ul className={styles.choices}>
      {templates.map((template) => (
        <li key={template.key}>
          <PlaceLink
            className={styles.choice}
            href={`${on}?step=basics&template=${encodeURIComponent(template.key)}`}
          >
            <TemplateAbout language={language} template={template} />
          </PlaceLink>
        </li>
      ))}
      {copies ? (
        <PlainStart icon="copy" href={`${on}?step=copy`}>
          {t("studio.new.copy")}
        </PlainStart>
      ) : null}
      <PlainStart icon="plus" href={`${on}?step=basics`}>
        {t("studio.new.blank")}
      </PlainStart>
    </ul>
  );
}
