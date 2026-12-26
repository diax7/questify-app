"use client";

import type { Language, TeamSponsor } from "@questify/shared";
import { useState, type ReactNode } from "react";
import { ParticipationFigures, RewardFigures } from "#src/components/analytics/EventFigures.tsx";
import { EventTotals } from "#src/components/analytics/EventTotals.tsx";
import styles from "#src/components/analytics/analytics.module.css";
import { ExportMenu } from "#src/components/analytics/ExportMenu.tsx";
import { QuestCards } from "#src/components/analytics/QuestCards.tsx";
import { SponsorFigures } from "#src/components/analytics/SponsorFigures.tsx";
import { Awaited, allOf } from "#src/components/organizer/Awaited.tsx";
import {
  eventApi,
  eventPages,
  useEventInfo,
  type EventInfo,
} from "#src/components/organizer/EventScope.tsx";
import { PagePart } from "#src/components/organizer/PagePart.tsx";
import { ActivityLines } from "#src/components/overview/ActivityChart.tsx";
import { QuestScoresScope } from "#src/components/QuestScoreBadge.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import {
  FIGURES_EVERY_MS,
  readActivity,
  readEconomy,
  readParticipation,
  readQuestFigures,
  readSponsors,
} from "#src/lib/analytics-reads.ts";
import { resultsOf } from "#src/lib/prizes.ts";
import { questItemsCollectedOf } from "#src/lib/quest-items.ts";
import { roomStage } from "#src/lib/room.ts";
import { sponsorName } from "#src/lib/sponsors.ts";
import { useConsoleRead, type ConsoleRead } from "#src/lib/use-console-read.ts";
import { useNow } from "#src/lib/use-now.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { Select } from "#src/ui/Field.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";

/** The event's figures, each part from its own read, so a slow one never holds the others. */
const useFigures = (api: string) => ({
  activity: useConsoleRead(`${api}/analytics/activity`, readActivity, FIGURES_EVERY_MS),
  participation: useConsoleRead(
    `${api}/analytics/participation`,
    readParticipation,
    FIGURES_EVERY_MS,
  ),
  quests: useConsoleRead(`${api}/analytics/quests`, readQuestFigures, FIGURES_EVERY_MS),
  economy: useConsoleRead(`${api}/analytics/economy`, readEconomy, FIGURES_EVERY_MS),
  // The prizes of the ranks and the items of quests are in no figure of the economy.
  results: useConsoleRead(`${api}/results`, resultsOf, FIGURES_EVERY_MS),
  items: useConsoleRead(`${api}/quest-items`, questItemsCollectedOf, FIGURES_EVERY_MS),
});

type Figures = ReturnType<typeof useFigures>;

/** One named part of the page: its shape while its figures are on their way, and "Try again" when they did not come. */
function Part<Value>({
  language,
  title,
  read,
  children,
}: Readonly<{
  language: Language;
  title: string;
  read: Readonly<{ state: ConsoleRead<Value>; reload: () => unknown }>;
  children: (value: Value) => ReactNode;
}>) {
  const { state } = read;
  return (
    <PagePart title={title}>
      <Awaited language={language} read={read} shape="figures">
        {state.kind === "ready" ? children(state.value) : null}
      </Awaited>
    </PagePart>
  );
}

/** The evening as its two lines, under its totals: how it went is what everything after it explains. */
function Evening({ info, figures }: Readonly<{ info: EventInfo; figures: Figures }>) {
  const now = useNow();
  const { activity, participation } = figures;
  return info.facts === null ? null : (
    <Awaited language={info.language} read={allOf(activity, participation)} shape="figures">
      <ActivityLines
        info={info}
        facts={info.facts}
        now={now}
        answers={{ activity: activity.state, participation: participation.state }}
      />
    </Awaited>
  );
}

/** How people came in and who came back; the days come from what was done on them. */
function Participated({ info, figures }: Readonly<{ info: EventInfo; figures: Figures }>) {
  const { language } = info;
  const t = useTranslator(language);
  const { activity, participation } = figures;
  return (
    <PagePart title={t("analytics.group.participation")}>
      <Awaited language={language} read={allOf(activity, participation)} shape="figures">
        {activity.state.kind === "ready" && participation.state.kind === "ready" ? (
          <ParticipationFigures
            language={language}
            data={participation.state.value}
            activity={activity.state.value}
          />
        ) : null}
      </Awaited>
    </PagePart>
  );
}

/** The whole event: its totals, how it went, how people came, what they did and what they took home. */
function EventAnalytics({ info, figures }: Readonly<{ info: EventInfo; figures: Figures }>) {
  const { language } = info;
  const t = useTranslator(language);
  const { participation, quests, economy, results, items } = figures;
  return (
    <QuestScoresScope organizerId={info.organizerId} eventId={info.eventId}>
      <EventTotals
        info={info}
        participation={participation}
        economy={economy}
        results={results}
        items={items}
      />
      <Evening info={info} figures={figures} />
      <Participated info={info} figures={figures} />
      <Part language={language} title={t("analytics.group.quests")} read={quests}>
        {(data) => <QuestCards language={language} data={data} />}
      </Part>
      <Part language={language} title={t("analytics.group.rewards")} read={economy}>
        {(data) => <RewardFigures language={language} data={data} />}
      </Part>
    </QuestScoresScope>
  );
}

/** Nobody has joined, so there is nothing to count: while people still can, the way to bring them in. */
function Nobody({ info }: Readonly<{ info: EventInfo }>) {
  const t = useTranslator(info.language);
  return (
    <StateView
      art="guide-wait"
      title={t("studio.empty.analytics")}
      action={
        roomStage(info.facts?.statusNow) === "over" ? undefined : (
          <ButtonLink variant="primary" href={`${eventPages(info)}/joining`}>
            {t("studio.menu.invite")}
          </ButtonLink>
        )
      }
    />
  );
}

/** All sponsors, or one, whose totals stand in the place of the event's figures (FR-1306); nothing without sponsors. */
function SponsorChoice({
  language,
  sponsors,
  value,
  choose,
}: Readonly<{
  language: Language;
  sponsors: readonly TeamSponsor[];
  value: string;
  choose: (sponsorId: string) => void;
}>) {
  const t = useTranslator(language);
  return (
    <Select
      className={styles.sponsors}
      aria-label={t("analytics.sponsor.label")}
      value={value}
      onChange={({ target }) => choose(target.value)}
    >
      <option value="">{t("analytics.sponsor.all")}</option>
      {sponsors.map((sponsor) => (
        <option key={sponsor.id} value={sponsor.id}>
          {sponsorName(sponsor, language)}
        </option>
      ))}
    </Select>
  );
}

/** What stands under the header: one sponsor's totals, the event's figures, or that there are none yet. */
function Body({
  info,
  api,
  figures,
  sponsor,
}: Readonly<{
  info: EventInfo;
  api: string;
  figures: Figures;
  sponsor: TeamSponsor | undefined;
}>) {
  const { state } = figures.participation;
  if (sponsor !== undefined) {
    return <SponsorFigures key={sponsor.id} language={info.language} api={api} sponsor={sponsor} />;
  }
  return state.kind === "ready" && state.value.joined === 0 ? (
    <Nobody info={info} />
  ) : (
    <EventAnalytics info={info} figures={figures} />
  );
}

/**
 * The event's analytics (T-607, T-608, FR-1201 to FR-1206, FR-1306, FR-1625, FR-1626): four totals, the evening as two
 * lines, then participation, quests and rewards, counts only and never a player. With one sponsor chosen the page shows
 * that sponsor's totals instead. The spreadsheets are behind one button in the header.
 */
export function AnalyticsPage({ language }: Readonly<{ language: Language }>) {
  const info = useEventInfo();
  return info === null ? null : <Analytics language={language} info={info} />;
}

function Analytics({ language, info }: Readonly<{ language: Language; info: EventInfo }>) {
  const t = useTranslator(language);
  const api = eventApi(info);
  const figures = useFigures(api);
  const sponsors = useConsoleRead(`${api}/sponsors`, readSponsors).state;
  const [sponsorId, setSponsorId] = useState("");
  const all = sponsors.kind === "ready" ? sponsors.value : [];
  const { state } = figures.participation;
  return (
    <Stack>
      <PageHeader
        title={t("analytics.title")}
        meta={
          state.kind === "ready" && state.value.rehearsal ? (
            <Badge tone="info">{t("analytics.rehearsal")}</Badge>
          ) : undefined
        }
        beside={
          all.length === 0 ? undefined : (
            <SponsorChoice
              language={language}
              sponsors={all}
              value={sponsorId}
              choose={setSponsorId}
            />
          )
        }
        primary={<ExportMenu language={language} api={api} sponsorId={sponsorId} />}
        primaryReads
      />
      <Body
        info={info}
        api={api}
        figures={figures}
        sponsor={all.find(({ id }) => id === sponsorId)}
      />
    </Stack>
  );
}
