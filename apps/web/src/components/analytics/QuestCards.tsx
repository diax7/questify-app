"use client";

import { formatNumber, type Language, type QuestsAnalytics } from "@questify/shared";
import { useState } from "react";
import styles from "#src/components/analytics/analytics.module.css";
import { ListCard } from "#src/components/analytics/ListCard.tsx";
import { useShareText } from "#src/components/analytics/use-count-words.ts";
import { useQuestScore } from "#src/components/QuestScoreBadge.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import {
  PANEL_ROWS,
  hardestOf,
  popularity,
  routesOf,
  type QuestRow,
  type Route,
} from "#src/lib/analytics.ts";
import { textFor } from "#src/lib/quests.ts";
import { BarRows, PanelGrid } from "#src/ui/Charts.tsx";
import { Badge, Muted } from "#src/ui/Feedback.tsx";
import { Select } from "#src/ui/Field.tsx";
import { Section, Stack } from "#src/ui/Section.tsx";

type Of = Readonly<{ language: Language; data: QuestsAnalytics }>;

/** Nobody sees it: in an Arabic line it keeps the percent sign at its number. */
const LTR = "\u200e";

/** What people thought of a quest (FR-1211): how many of those who rated it liked it, in detail with both thumbs. */
function Liked({
  language,
  questId,
  detail,
}: Readonly<{ language: Language; questId: string; detail: boolean }>) {
  const t = useTranslator(language);
  const score = useQuestScore(questId);
  if (score === null) {
    return null;
  }
  const number = (value: number) => formatNumber(value, language);
  return (
    <span>
      {detail
        ? t("quests.rating.score", {
            percent: `${LTR}${number(score.percent)}`,
            up: number(score.up),
            down: number(score.down),
          })
        : t("office.liked", { count: number(score.up), all: number(score.up + score.down) })}
    </span>
  );
}

/** Quests with their players and their rate (FR-1204). */
function QuestBars({
  language,
  rows,
  detail = false,
}: Readonly<{ language: Language; rows: readonly QuestRow[]; detail?: boolean }>) {
  const shareText = useShareText(language);
  return (
    <BarRows
      rows={rows.map((row) => ({
        key: row.id,
        label: <bdi>{textFor(row.title, language)}</bdi>,
        value: shareText(row.done, row.percent),
        share: (row.percent ?? 0) / 100,
        meta: (
          <span className={styles.under}>
            <bdi>{textFor(row.category, language)}</bdi>
            <Liked language={language} questId={row.id} detail={detail} />
          </span>
        ),
      }))}
    />
  );
}

/** The quests most people completed, and the ones fewest did among the rest. */
function Popular({ language, data }: Of) {
  const t = useTranslator(language);
  const { all, most, least } = popularity(data);
  const every =
    all.length > PANEL_ROWS ? <QuestBars detail language={language} rows={all} /> : null;
  return (
    <PanelGrid>
      <ListCard language={language} title={t("office.mostDone")} all={every}>
        <QuestBars language={language} rows={most} />
      </ListCard>
      {least.length === 0 ? null : (
        <ListCard language={language} title={t("office.leastDone")} all={every}>
          <QuestBars language={language} rows={least} />
        </ListCard>
      )}
    </PanelGrid>
  );
}

/** The route shown, by its name; where the event has several, the choice between them. */
function RouteChoice({
  language,
  routes,
  shown,
  choose,
}: Readonly<{
  language: Language;
  routes: readonly Route[];
  shown: Route;
  choose: (id: string) => void;
}>) {
  const t = useTranslator(language);
  return routes.length === 1 ? (
    <Muted as="span" dir="auto">
      {textFor(shown.name, language)}
    </Muted>
  ) : (
    <Select
      className={styles.category}
      aria-label={t("analytics.funnel.choose")}
      value={shown.id}
      onChange={({ target }) => choose(target.value)}
    >
      {routes.map(({ id, name }) => (
        <option key={id} value={id}>
          {textFor(name, language)}
        </option>
      ))}
    </Select>
  );
}

/**
 * A category in order, step by step (FR-1204): how many came this far, and between two steps where most of them stopped.
 * It opens on the route that lost the most. An event without one has no such card.
 */
function Stops({ language, data }: Of) {
  const t = useTranslator(language);
  const [picked, choose] = useState<string | null>(null);
  const routes = routesOf(data);
  const route = routes.find(({ id }) => id === picked) ?? hardestOf(routes);
  const number = (value: number) => formatNumber(value, language);
  return route === undefined ? null : (
    <Section
      level={3}
      title={t("analytics.stops")}
      actions={<RouteChoice language={language} routes={routes} shown={route} choose={choose} />}
    >
      <BarRows
        ordered
        rows={route.steps.map(({ id, title, done, share, skipped, stopped }) => ({
          key: id,
          label: <bdi>{textFor(title, language)}</bdi>,
          flag: skipped ? <Badge tone="info">{t("control.quests.skipped")}</Badge> : undefined,
          value: number(done),
          share,
          meta:
            stopped === null ? undefined : (
              <Badge tone="warning">
                {t("office.stopped", { count: number(stopped.count), all: number(stopped.of) })}
              </Badge>
            ),
        }))}
      />
    </Section>
  );
}

/** Quests and categories (FR-1204): what most and what fewest completed, and where people stopped on the way. */
export function QuestCards({ language, data }: Of) {
  const t = useTranslator(language);
  return data.categories.every(({ quests }) => quests.length === 0) ? (
    <Muted>{t("studio.empty.quests")}</Muted>
  ) : (
    <Stack>
      <Popular language={language} data={data} />
      <Stops language={language} data={data} />
    </Stack>
  );
}
