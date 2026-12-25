"use client";

import type { Language } from "@questify/shared";
import { useId } from "react";
import { EventCover } from "#src/components/event/EventCover.tsx";
import { CardStep, News, pagesOf, useCard } from "#src/components/overview/card-parts.tsx";
import styles from "#src/components/overview/overview.module.css";
import { nameFor, STATUS_TONE } from "#src/lib/events.ts";
import type { HomeCard } from "#src/lib/home-cards.ts";
import { translatorFor } from "#src/lib/language.ts";
import { whenFacts } from "#src/lib/spans.ts";
import { AppLink } from "#src/ui/AppLink.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { Facts } from "#src/ui/ListRow.tsx";

export type CardProps = Readonly<{
  language: Language;
  card: HomeCard;
  now: number;
  /** Whether this person works for more than one organizer, so each card says for which. */
  several: boolean;
}>;

/**
 * One event on Home, after the large one: a strip of its cover, which one it is (now, next, last), where it stands, when
 * it runs, what is happening, and the same main button as on its own page (OD-19). Its name opens it, and so does the
 * rest of the card.
 */
export function EventCard({ language, card, now, several }: CardProps) {
  const t = translatorFor(language);
  const titleId = useId();
  const { news, step } = useCard(card);
  const { event, organizerId, organizerName } = card.of;
  const pages = pagesOf(language, card.of);
  return (
    <article className={styles.card} aria-labelledby={titleId}>
      <div className={styles.strip}>
        <EventCover
          organizerId={organizerId}
          eventId={event.id}
          name={event.name}
          banner={event.branding?.banner}
        />
      </div>
      <div className={styles.cardBody}>
        <p className={styles.when}>{t(`studio.home.${card.when}`)}</p>
        <div className={styles.cardTitle}>
          <h2 id={titleId}>
            <AppLink className={styles.open} href={pages}>
              <bdi>{nameFor(event, language)}</bdi>
            </AppLink>
          </h2>
          <Badge tone={STATUS_TONE[event.statusNow]}>{t(`events.status.${event.statusNow}`)}</Badge>
        </div>
        <Facts facts={[...whenFacts(event, now, language), several && organizerName]} />
        <News language={language} pages={pages} news={news} />
        <CardStep language={language} pages={pages} step={step} main={false} />
      </div>
    </article>
  );
}
