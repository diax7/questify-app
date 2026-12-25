"use client";

import { joinList, type Language } from "@questify/shared";
import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { StartStep } from "#src/components/new-event/StartStep.tsx";
import { EventCard } from "#src/components/overview/EventCard.tsx";
import { EventHero } from "#src/components/overview/EventHero.tsx";
import { HomeWaiting } from "#src/components/overview/HomeWaiting.tsx";
import styles from "#src/components/overview/overview.module.css";
import { homeCards, type HomeCard, type OwnedEvent } from "#src/lib/home-cards.ts";
import { translatorFor } from "#src/lib/language.ts";
import type { Membership } from "#src/lib/staff-api.ts";
import { useHeld } from "#src/lib/use-held.ts";
import { useHomeEvents } from "#src/lib/use-home-events.ts";
import { useKeptFocus } from "#src/lib/use-kept-focus.ts";
import { useNow } from "#src/lib/use-now.ts";
import { Button } from "#src/ui/Button.tsx";
import { Failed } from "#src/ui/Failed.tsx";
import { Notice } from "#src/ui/Feedback.tsx";
import { Section } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";

/**
 * With no event yet, Home is the first step of a new one (OD-18), for an organizer this person may create one in. Somebody
 * who works for several reads for which.
 */
function NoEvents({
  language,
  memberships,
}: Readonly<{ language: Language; memberships: readonly Membership[] }>) {
  const t = translatorFor(language);
  const where = memberships.find(({ eventScope }) => eventScope === null);
  if (where === undefined) {
    return <StateView art="lantern-unlit" title={t("studio.empty.assigned")} />;
  }
  return (
    <Section
      title={
        <>
          {t("events.new")}
          {memberships.length === 1 ? null : (
            <>
              {" · "}
              <bdi>{where.organizerName}</bdi>
            </>
          )}
        </>
      }
    >
      <StartStep language={language} organizerId={where.organizerId} copies={false} />
    </Section>
  );
}

/** The first event large, the others beside each other under it. */
function Cards({
  cards: [first, ...others],
  ...shown
}: Readonly<{ language: Language; cards: readonly HomeCard[]; now: number; several: boolean }>) {
  return first === undefined ? null : (
    <section className={styles.home} aria-label={translatorFor(shown.language)("events.title")}>
      <EventHero key={first.of.event.id} {...shown} card={first} />
      {others.length === 0 ? null : (
        <div className={styles.cards}>
          {others.map((card) => (
            <EventCard key={card.of.event.id} {...shown} card={card} />
          ))}
        </div>
      )}
    </section>
  );
}

/** The cards of this moment. Under an open drawer they stay as they are: somebody may be writing in it. */
function useCards(events: readonly OwnedEvent[], now: number): readonly HomeCard[] {
  const next = useMemo(() => homeCards(events, now), [events, now]);
  return useHeld(next, useSearchParams().has("edit"));
}

/** What could be read. An organizer whose events could not be is named, and the others stand. */
function Read({
  language,
  memberships,
  events,
  missing,
  now,
  reload,
}: Readonly<{
  language: Language;
  memberships: readonly Membership[];
  events: readonly OwnedEvent[];
  missing: readonly string[];
  now: number;
  reload: () => void;
}>) {
  const t = translatorFor(language);
  const cards = useCards(events, now);
  return (
    <>
      {missing.length === 0 ? null : (
        <Notice tone="warning" role="status">
          {t("state.failed")} · {joinList(missing, language)}{" "}
          <Button size="sm" onClick={reload}>
            {t("common.retry")}
          </Button>
        </Notice>
      )}
      <Cards language={language} cards={cards} now={now} several={memberships.length > 1} />
      {cards.length === 0 && missing.length === 0 ? (
        <NoEvents language={language} memberships={memberships} />
      ) : null}
    </>
  );
}

/**
 * The events that matter now, for everyone who works at one (OD-19): what runs, what comes next and what ended last, over
 * all the organizers they belong to.
 */
export function HomeEvents({
  language,
  memberships,
}: Readonly<{ language: Language; memberships: readonly Membership[] }>) {
  const { state, reload } = useHomeEvents(memberships);
  const now = useNow();
  useKeptFocus();
  if (state.kind === "failed") {
    return <Failed language={language} retry={reload} />;
  }
  if (state.kind === "loading" || now === null) {
    return <HomeWaiting language={language} />;
  }
  const { events, missing } = state;
  return <Read {...{ language, memberships, events, missing, now, reload }} />;
}
