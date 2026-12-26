"use client";

import { DEFAULT_TERMS, readEventTerms, type EventTerms, type Language } from "@questify/shared";
import { eventApi } from "#src/components/organizer/EventScope.tsx";
import { ZoneScope } from "#src/components/organizer/use-event-zone.ts";
import { CardStep, LIVE_MS, News, pagesOf, useCard } from "#src/components/overview/card-parts.tsx";
import { NeedsYou } from "#src/components/overview/NeedsYou.tsx";
import styles from "#src/components/overview/overview.module.css";
import { Podium } from "#src/components/overview/Podium.tsx";
import { useQueue } from "#src/components/overview/use-queue.ts";
import { StatusMark } from "#src/components/ReadinessParts.tsx";
import { NumberStrip } from "#src/components/run/NumberStrip.tsx";
import { TermsScope, useTranslator } from "#src/components/TermsScope.tsx";
import { controlViewOf, type ControlView } from "#src/lib/control-room.ts";
import { readEvent } from "#src/lib/events.ts";
import type { HomeCard } from "#src/lib/home-cards.ts";
import {
  ANNOUNCE,
  CONTROL,
  HOME_QUEUE_ROWS,
  LOW_STOCK,
  eveningOf,
  type Checklist,
  type CheckRow,
} from "#src/lib/overview.ts";
import { itemLine, itemTitle, readinessHref } from "#src/lib/readiness.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import { Badge } from "#src/ui/Feedback.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { ReadOnlyPart } from "#src/ui/ReadOnly.tsx";

type Shown = Readonly<{ language: Language; card: HomeCard }>;

/** The evening so far in the four numbers of the event's own page. Their places are kept until they come. */
function EveningCounts({
  language,
  pages,
  view,
  failed,
}: Readonly<{ language: Language; pages: string; view: ControlView | null; failed: boolean }>) {
  const t = useTranslator(language);
  const lost = failed ? t("state.failed") : undefined;
  const { players, playing, done, low, runsLow } = eveningOf(view, language);
  return (
    <NumberStrip
      flat
      row
      label={t("control.counters")}
      numbers={[
        { label: t("studio.menu.players"), value: players, lost, href: `${pages}/players` },
        { label: t("studio.playing"), value: playing, lost, href: `${pages}/control` },
        { label: t("studio.done"), value: done, lost, href: `${pages}/analytics` },
        {
          label: t("studio.low"),
          value: low,
          lost,
          href: `${pages}${LOW_STOCK}`,
          waits: runsLow,
        },
      ]}
    />
  );
}

/** The evening: its numbers, the first things that need somebody, by name, and the ways into it this person has. */
function Tonight({ language, card: { of } }: Shown) {
  const pages = pagesOf(language, of);
  const event = { language, organizerId: of.organizerId, eventId: of.event.id, owner: of.owner };
  const { state } = useConsoleRead(`${eventApi(event)}/control`, controlViewOf, LIVE_MS);
  const reads = useQueue(eventApi(event), HOME_QUEUE_ROWS);
  return (
    <>
      <EveningCounts
        language={language}
        pages={pages}
        view={state.kind === "ready" ? state.value : null}
        failed={state.kind === "failed"}
      />
      <NeedsYou info={event} reads={reads} small />
      <CardStep
        language={language}
        pages={pages}
        step={CONTROL}
        {...(of.readOnly ? {} : { also: ANNOUNCE })}
        main
      />
    </>
  );
}

const termsOf = (body: unknown): EventTerms | undefined => {
  const event = readEvent(body);
  return event === undefined ? undefined : readEventTerms(event.terms);
};

/** The event that runs, on its own clock and in its own words, as on its own pages; the words come with its single read. */
function NowPanel(shown: Shown) {
  const { event, organizerId } = shown.card.of;
  const { state } = useConsoleRead(eventApi({ organizerId, eventId: event.id }), termsOf);
  return (
    <ReadOnlyPart readOnly={shown.card.of.readOnly}>
      <ZoneScope value={event.timezone}>
        <TermsScope terms={state.kind === "ready" ? state.value : DEFAULT_TERMS}>
          <Tonight {...shown} />
        </TermsScope>
      </ZoneScope>
    </ReadOnlyPart>
  );
}

/** One line that is still open: what it is and what it reads now. The page where it is settled is behind it. */
function OpenLine({
  language,
  pages,
  row: { item, waitsFor },
}: Readonly<{ language: Language; pages: string; row: CheckRow }>) {
  const t = useTranslator(language);
  return (
    <ListRow
      language={language}
      picture={<StatusMark status={item.status} />}
      title={itemTitle(t, item)}
      href={readinessHref(pages, item.key)}
      state={
        waitsFor === null ? null : (
          <Badge tone="info">
            {t(waitsFor === "owner" ? "studio.state.waitingOwner" : "studio.state.waitingQuestify")}
          </Badge>
        )
      }
      facts={[itemLine(t, item, language)]}
    />
  );
}

/** As many open lines as stand beside the cover without making it higher. */
const OPEN_LINES = 3;

const openLines = ({ needed, check }: Checklist): readonly CheckRow[] =>
  [...needed, ...check].slice(0, OPEN_LINES);

/** The event to come: how far its checklist is, and the first lines that are still open. */
function NextPanel({ language, card }: Shown) {
  const t = useTranslator(language);
  const { news, step } = useCard(card);
  const pages = pagesOf(language, card.of);
  const checklist = news === null || news === "none" ? null : news.ready;
  const open = checklist === null ? [] : openLines(checklist);
  return (
    <>
      <News language={language} pages={pages} news={news} />
      {news === null ? <span className={styles.boneRows} aria-hidden="true" /> : null}
      {open.length === 0 ? null : (
        <List flat label={t("readiness.title")}>
          {open.map((row) => (
            <OpenLine key={row.item.key} language={language} pages={pages} row={row} />
          ))}
        </List>
      )}
      <CardStep language={language} pages={pages} step={step} main />
    </>
  );
}

/** The last event: who won, and what is left to close. */
function LastPanel({ language, card }: Shown) {
  const { news, step } = useCard(card);
  const pages = pagesOf(language, card.of);
  const winners = news === null || news === "none" ? [] : news.winners;
  return (
    <>
      {news === null ? <span className={styles.boneRows} aria-hidden="true" /> : null}
      {winners.length === 0 ? null : <Podium language={language} places={winners} />}
      <CardStep language={language} pages={pages} step={step} main />
    </>
  );
}

/** What stands beside the large cover, by where its event is in its life. */
export const HERO_PANELS = { now: NowPanel, next: NextPanel, last: LastPanel } as const;
