"use client";

import {
  ANALYTICS_SCHEMAS,
  formatNumber,
  toLocalInput,
  type ActivityAnalytics,
  type Language,
  type MessageKey,
  type Participation,
} from "@questify/shared";
import { useState } from "react";
import { eventApi } from "#src/components/organizer/EventScope.tsx";
import type { Own } from "#src/components/overview/EventHead.tsx";
import styles from "#src/components/overview/overview.module.css";
import { useTranslator } from "#src/components/TermsScope.tsx";
import {
  joinsOf,
  namesOf,
  pointsOf,
  questsOf,
  viewsOf,
  type Activity,
  type Line,
  type Unit,
} from "#src/lib/activity.ts";
import { axisTicks } from "#src/lib/analytics.ts";
import { useConsoleRead, type ConsoleRead } from "#src/lib/use-console-read.ts";
import { LineChart } from "#src/ui/Charts.tsx";
import { Muted } from "#src/ui/Feedback.tsx";
import { Section, SubHeading } from "#src/ui/Section.tsx";
import { Tabs } from "#src/ui/Tabs.tsx";

const participationOf = (body: unknown) => ANALYTICS_SCHEMAS.participation.safeParse(body).data;
const activityOf = (body: unknown) => ANALYTICS_SCHEMAS.activity.safeParse(body).data;

/** An hour's figures need no newer answer than this. */
const EVERY_MS = 5 * 60_000;

/** How long one step of a line is, beside its name. */
const STEP: Readonly<Record<Unit, MessageKey>> = {
  hour: "office.hourly",
  day: "office.daily",
  week: "office.weekly",
};

/** One line under its name: how long its steps are, the names of its hours or days, and when it was highest. */
function DrawnLine({
  language,
  title,
  activity,
  open,
}: Readonly<{
  language: Language;
  title: MessageKey;
  activity: Activity;
  /** Its last hour or day still runs. */
  open: boolean;
}>) {
  const t = useTranslator(language);
  const number = (value: number) => formatNumber(value, language);
  const points = pointsOf(activity, language);
  const most = Math.max(...points.map(({ value }) => value));
  const peak = points.find(({ value }) => value === most);
  const first = points[0];
  const last = points.at(-1);
  if (first === undefined || last === undefined || peak === undefined) {
    return null;
  }
  return (
    <div className={styles.chart}>
      <div className={styles.chartHead}>
        <SubHeading>{t(title)}</SubHeading>
        <Muted as="span">{t(STEP[activity.unit])}</Muted>
      </div>
      <LineChart
        points={points}
        ticks={axisTicks(most)}
        name={t(title)}
        summary={`${first.label}: ${number(first.value)} · ${last.label}: ${number(last.value)}`}
        marks={{
          ...namesOf(activity, language),
          peak: most === 0 ? null : `${peak.short} · ${number(most)}`,
          open,
        }}
        format={number}
      />
    </div>
  );
}

/** The two answers the lines are drawn from. */
type Answers = Readonly<{
  activity: ConsoleRead<ActivityAnalytics>;
  participation: ConsoleRead<Participation>;
}>;

/** What each line is drawn from; one that could not be read, or in which nothing has happened yet, is left out. */
const linesOf = ({ activity, participation }: Answers): readonly Line<MessageKey>[] =>
  [
    {
      title: "studio.done" as const,
      activity: activity.kind === "ready" ? questsOf(activity.value) : null,
    },
    {
      title: "studio.joined" as const,
      activity: participation.kind === "ready" ? joinsOf(participation.value) : null,
    },
  ].flatMap(({ title, activity: line }) =>
    line === null || line.buckets.length === 0 ? [] : [{ title, activity: line }],
  );

/**
 * The evening as two lines: the quests finished and the people who joined, hour by hour (FR-1028). A live event opens on
 * today where today has a line to show. There is nothing here until there is.
 */
export function ActivityLines({
  info: { language },
  facts,
  now,
  answers,
}: Own & Readonly<{ now: number | null; answers: Answers }>) {
  const t = useTranslator(language);
  const live = facts.statusNow === "live" && now !== null;
  const [whole, setWhole] = useState(false);
  const { all, today } = viewsOf(
    linesOf(answers),
    live ? toLocalInput(new Date(now), facts.timezone) : null,
  );
  const shown = whole || today === null ? all : today;
  if (shown.length === 0) {
    return null;
  }
  const tab = (key: "today" | "all", label: MessageKey) => ({
    key,
    label: t(label),
    current: whole === (key === "all"),
    select: () => setWhole(key === "all"),
  });
  return (
    <Section
      title={t("studio.activity")}
      look="sub"
      actions={
        today === null ? undefined : (
          <Tabs
            label={t("studio.activity")}
            items={[tab("today", "studio.today"), tab("all", "studio.list.all")]}
          />
        )
      }
    >
      <div className={styles.charts}>
        {shown.map(({ title, activity }) => (
          <DrawnLine
            key={title}
            language={language}
            title={title}
            activity={activity}
            open={live}
          />
        ))}
      </div>
    </Section>
  );
}

/** The same lines for a page that has no other use for their answers. */
export function ActivityChart({ info, facts, now }: Own & Readonly<{ now: number | null }>) {
  const api = `${eventApi(info)}/analytics`;
  const every = facts.statusNow === "live" ? EVERY_MS : undefined;
  const activity = useConsoleRead(`${api}/activity`, activityOf, every).state;
  const participation = useConsoleRead(`${api}/participation`, participationOf, every).state;
  return (
    <ActivityLines info={info} facts={facts} now={now} answers={{ activity, participation }} />
  );
}
