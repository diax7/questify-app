"use client";

import { formatNumber, type Language } from "@questify/shared";
import { useCallback } from "react";
import { Lanterns } from "#src/components/overview/Lanterns.tsx";
import styles from "#src/components/overview/overview.module.css";
import {
  CARD_READS,
  newsOf,
  stepWithout,
  type CardNews,
  type HomeCard,
  type OwnedEvent,
} from "#src/lib/home-cards.ts";
import { translatorFor } from "#src/lib/language.ts";
import type { Step } from "#src/lib/overview.ts";
import { handleOf } from "#src/lib/players.ts";
import type { Place } from "#src/lib/prizes.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import { Avatar } from "#src/ui/Avatar.tsx";
import { ButtonLink } from "#src/ui/Button.tsx";
import { TextLink } from "#src/ui/Text.tsx";

/** What is counted on Home is as old as the menu's badges may be. */
export const LIVE_MS = 60_000;

const apiOf = ({ organizerId, event }: OwnedEvent): string =>
  `/v1/organizers/${organizerId}/events/${event.id}`;

/** The address of the event's own page; its other pages follow it. */
export const pagesOf = (language: Language, { organizerId, event }: OwnedEvent): string =>
  `/${language}/organizers/${organizerId}/events/${event.id}`;

/** What is behind a card: `null` for what is still on its way, `"none"` for news that could not be read. */
export type CardRead = Readonly<{ news: CardNews | "none" | null; step: Step | null }>;

/** The one read behind a card; the card stands without it, only with less to say. */
export function useCard({ when, of }: HomeCard): CardRead {
  const { statusNow } = of.event;
  const { owner, readOnly } = of;
  const read = useCallback(
    (body: unknown) => newsOf(when, { statusNow, owner, readOnly }, body),
    [when, statusNow, owner, readOnly],
  );
  const { state } = useConsoleRead(
    `${apiOf(of)}${CARD_READS[when]}`,
    read,
    when === "now" ? LIVE_MS : undefined,
  );
  if (state.kind === "ready") {
    return { news: state.value, step: state.value.step };
  }
  return { news: state.kind === "failed" ? "none" : null, step: stepWithout(when, state.kind) };
}

/** How far the checklist is: its lanterns, and the same in words. */
function Ready({
  language,
  done,
  total,
}: Readonly<{ language: Language; done: number; total: number }>) {
  const number = (value: number) => formatNumber(value, language);
  return (
    <>
      <Lanterns done={done} total={total} />
      <span>
        {translatorFor(language)("studio.ready", { done: number(done), total: number(total) })}
      </span>
    </>
  );
}

/** The faces of the first three, and the name of the first. */
function Winners({
  language,
  winners,
}: Readonly<{ language: Language; winners: readonly [Place, ...Place[]] }>) {
  const [first] = winners;
  return (
    <>
      <span className={styles.faces}>
        {winners.map(({ enrollmentId, player }) => (
          <Avatar
            key={enrollmentId}
            name={player.avatar}
            username={player.username ?? ""}
            size={36}
          />
        ))}
      </span>
      <span>
        {translatorFor(language)("results.place", { rank: formatNumber(first.rank, language) })}{" "}
        <strong>
          <bdi>{handleOf(first.player.username, language)}</bdi>
        </strong>
      </span>
    </>
  );
}

const some = <Item,>(items: readonly Item[]): items is readonly [Item, ...Item[]] =>
  items.length > 0;

function Known({
  language,
  pages,
  news: { ready, waiting, winners },
}: Readonly<{ language: Language; pages: string; news: CardNews }>) {
  const t = translatorFor(language);
  if (ready !== null) {
    return <Ready language={language} done={ready.done} total={ready.total} />;
  }
  if (waiting === null) {
    return some(winners) ? <Winners language={language} winners={winners} /> : null;
  }
  return waiting === 0 ? (
    <span>{t("studio.state.clear")}</span>
  ) : (
    <TextLink strong href={`${pages}/inbox`}>
      {`${t("inbox.title")} ${formatNumber(waiting, language)}`}
    </TextLink>
  );
}

/**
 * What is happening in the event: how far its checklist is, how much waits, or who won. Its place is kept until it is
 * known, so nothing on the page moves when it comes.
 */
export function News({
  language,
  pages,
  news,
}: Readonly<{ language: Language; pages: string; news: CardRead["news"] }>) {
  return (
    <div className={styles.news}>
      {news === null ? <span className={styles.bone} /> : null}
      {news === null || news === "none" ? null : (
        <Known language={language} pages={pages} news={news} />
      )}
    </div>
  );
}

/** The card's button, and on the large card of a running event a second one beside it. */
export function CardStep({
  language,
  pages,
  step,
  also,
  main,
}: Readonly<{
  language: Language;
  pages: string;
  step: Step | null;
  also?: Step;
  main: boolean;
}>) {
  const t = translatorFor(language);
  return (
    <div className={styles.cardAction}>
      {step === null ? (
        <span className={styles.boneButton} />
      ) : (
        <ButtonLink variant={main ? "primary" : "secondary"} href={`${pages}${step.path}`}>
          {t(step.says)}
        </ButtonLink>
      )}
      {also === undefined ? null : (
        <ButtonLink href={`${pages}${also.path}`}>{t(also.says)}</ButtonLink>
      )}
    </div>
  );
}
