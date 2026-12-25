"use client";

import { useId, type CSSProperties } from "react";
import { EventCover } from "#src/components/event/EventCover.tsx";
import { pagesOf } from "#src/components/overview/card-parts.tsx";
import type { CardProps } from "#src/components/overview/EventCard.tsx";
import { HERO_PANELS } from "#src/components/overview/HeroPanels.tsx";
import styles from "#src/components/overview/overview.module.css";
import { ON_COVER } from "#src/lib/covers.ts";
import { nameFor, STATUS_TONE } from "#src/lib/events.ts";
import { translatorFor } from "#src/lib/language.ts";
import { whenFacts } from "#src/lib/spans.ts";
import { AppLink } from "#src/ui/AppLink.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { Facts } from "#src/ui/ListRow.tsx";

/** The colours of the words on a cover, as their contrast is tested (`design/covers.test.ts`). */
const WORDS_ON_COVER = {
  "--on-cover": ON_COVER.ink,
  "--on-cover-label": ON_COVER.label,
  "--under-words": `color-mix(in srgb, ${ON_COVER.ground} ${ON_COVER.thick * 100}%, transparent)`,
} as CSSProperties;

/**
 * The event that matters most right now, large at the top of Home. One half is its cover with its name and its times on
 * it; the other says how it goes: the evening's numbers and what needs somebody, how far its checklist is, or who won,
 * with the page's one main button. Its name opens it, and so does the cover.
 */
export function EventHero({ language, card, now, several }: CardProps) {
  const t = translatorFor(language);
  const titleId = useId();
  const { event, organizerId, organizerName } = card.of;
  const Panel = HERO_PANELS[card.when];
  return (
    <article className={styles.hero} aria-labelledby={titleId}>
      <div className={styles.stage}>
        <EventCover
          organizerId={organizerId}
          eventId={event.id}
          name={event.name}
          banner={event.branding?.banner}
        />
        <div className={styles.onCover} style={WORDS_ON_COVER}>
          <p className={styles.when}>
            {t(`studio.home.${card.when}`)}
            <Badge tone={STATUS_TONE[event.statusNow]}>
              {t(`events.status.${event.statusNow}`)}
            </Badge>
          </p>
          <h2 id={titleId}>
            <AppLink className={styles.open} href={pagesOf(language, card.of)}>
              <bdi>{nameFor(event, language)}</bdi>
            </AppLink>
          </h2>
          <Facts facts={[...whenFacts(event, now, language), several && organizerName]} />
        </div>
      </div>
      <div className={styles.panel}>
        <Panel language={language} card={card} />
      </div>
    </article>
  );
}
