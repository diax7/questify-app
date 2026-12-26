"use client";

import {
  ANALYTICS_SCHEMAS,
  formatNumber,
  inboxSchema,
  type Economy,
  type Inbox,
  type Language,
  type Participation,
} from "@questify/shared";
import { eventApi, eventPages, type EventInfo } from "#src/components/organizer/EventScope.tsx";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { ActivityChart } from "#src/components/overview/ActivityChart.tsx";
import {
  EventHead,
  StepButton,
  useEventMenu,
  type Own,
} from "#src/components/overview/EventHead.tsx";
import styles from "#src/components/overview/overview.module.css";
import { Podium } from "#src/components/overview/Podium.tsx";
import { NumberStrip } from "#src/components/run/NumberStrip.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { controlViewOf, questsDone } from "#src/lib/control-room.ts";
import {
  REPORT,
  closingStep,
  inboxCount,
  wrapUpOf,
  type Closing,
  type WrapRow,
} from "#src/lib/overview.ts";
import { resultsOf, type Results } from "#src/lib/prizes.ts";
import { prizesOut } from "#src/lib/result-steps.ts";
import { useConsoleRead, type ConsoleRead } from "#src/lib/use-console-read.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { Failed } from "#src/ui/Failed.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { useReadOnly } from "#src/ui/ReadOnly.tsx";
import { Stack, SubHeading, Toolbar } from "#src/ui/Section.tsx";
import { Skeleton } from "#src/ui/Skeleton.tsx";
import { TextLink } from "#src/ui/Text.tsx";

const inboxOf = (body: unknown): Inbox | undefined => inboxSchema.safeParse(body).data;
const participationOf = (body: unknown): Participation | undefined =>
  ANALYTICS_SCHEMAS.participation.safeParse(body).data;
const economyOf = (body: unknown): Economy | undefined =>
  ANALYTICS_SCHEMAS.economy.safeParse(body).data;

/** What was read, or null: a part whose answer did not come is left out, and the rest of the page stands. */
const valueOf = <T,>(state: ConsoleRead<T>): T | null =>
  state.kind === "ready" ? state.value : null;

/** The evening's figures, each read on its own. */
function useFigures(info: EventInfo) {
  const api = eventApi(info);
  return {
    participation: valueOf(useConsoleRead(`${api}/analytics/participation`, participationOf).state),
    economy: valueOf(useConsoleRead(`${api}/analytics/economy`, economyOf).state),
    control: valueOf(useConsoleRead(`${api}/control`, controlViewOf).state),
  };
}

/** The first three. Nobody scored: then the page has no winners to show, and says nothing about it. */
function Winners({ info, results }: Readonly<{ info: EventInfo; results: Results }>) {
  const { language } = info;
  const t = useTranslator(language);
  const top = results.places.slice(0, 3);
  return top.length === 0 ? null : (
    <section className={styles.group} aria-labelledby="winners-title">
      <div className={styles.groupHead}>
        <SubHeading as="h2" id="winners-title">
          {t("studio.results")}
        </SubHeading>
        <TextLink href={`${eventPages(info)}/prizes`}>{t("studio.list.all")}</TextLink>
      </div>
      <Podium language={language} places={top} />
    </section>
  );
}

const WRAP_TITLES = {
  confirm: "studio.confirmResults",
  reveal: "studio.reveal",
  collect: "studio.collect",
  inbox: "inbox.title",
} as const satisfies Readonly<Record<WrapRow["key"], unknown>>;

/** What is left to close. Each line ticks itself, and one that is left opens where it is done. */
function LastSteps({ info, rows }: Readonly<{ info: EventInfo; rows: readonly WrapRow[] }>) {
  const { language } = info;
  const t = useTranslator(language);
  return rows.length === 0 ? null : (
    <section className={styles.group} aria-labelledby="last-title">
      <SubHeading as="h2" id="last-title">
        {t("studio.lastSteps")}
      </SubHeading>
      <List>
        {rows.map(({ key, done, left, step, waitsFor }) => {
          const count = formatNumber(left, language);
          const title = t(WRAP_TITLES[key], { count });
          // The Inbox with its number, as everywhere (ADR-886).
          const name = key === "inbox" && left > 0 ? `${title} ${count}` : title;
          return (
            <ListRow
              key={key}
              tight
              language={language}
              title={name}
              href={step === null ? undefined : `${eventPages(info)}${step.path}`}
              art={done ? "lantern-lit" : "lantern-unlit"}
              state={
                done ? (
                  <Badge tone="success">{t("studio.finished")}</Badge>
                ) : waitsFor === "owner" ? (
                  <Badge tone="info">{t("studio.state.waitingOwner")}</Badge>
                ) : null
              }
              action={
                step === null ? undefined : (
                  <StepButton
                    info={info}
                    step={step}
                    size="sm"
                    name={name}
                    label={t("readiness.open")}
                  />
                )
              }
            />
          );
        })}
      </List>
    </section>
  );
}

type Figures = ReturnType<typeof useFigures>;

/** What the page knows of what is left to close. */
const closingOf = (
  results: Results | null,
  { economy }: Figures,
  inbox: Inbox | null,
): Closing => ({
  results: results?.state ?? null,
  uncollected: economy?.unclaimed ?? null,
  winnersWait: results !== null && prizesOut(results.places).waiting > 0,
  inbox: inbox === null ? null : inboxCount(inbox),
});

/** The evening in four numbers; one that could not be read is left out. */
function Totals({
  language,
  figures: { participation, economy, control },
}: Readonly<{ language: Language; figures: Figures }>) {
  const t = useTranslator(language);
  const number = (value: number) => formatNumber(value, language);
  const numbers = [
    participation !== null && { label: t("studio.joined"), value: number(participation.joined) },
    participation !== null && {
      label: t("studio.played"),
      info: infoTip(t, "analytics.activeHint"),
      value: number(participation.active),
    },
    control !== null && { label: t("studio.done"), value: number(questsDone(control)) },
    economy !== null && {
      label: t("analytics.spent"),
      info: infoTip(t, "analytics.spentHint"),
      value: number(economy.spent),
    },
  ].filter((one) => one !== false);
  return numbers.length === 0 ? null : (
    <NumberStrip label={t("report.numbers")} numbers={numbers} />
  );
}

/** What people take away from an event: its report, its files, and the event itself for the next time. */
function TakeAway({ info, report }: Readonly<{ info: EventInfo; report: boolean }>) {
  const { language, organizerId, eventId, canCreate } = info;
  const t = useTranslator(language);
  const readOnly = useReadOnly();
  const copies = canCreate && !readOnly;
  const pages = eventPages(info);
  return (
    <Toolbar>
      {report ? (
        <ButtonLink href={`${pages}/analytics/report`}>
          <Icon name="file" />
          {t("studio.menu.report")}
        </ButtonLink>
      ) : null}
      <ButtonLink href={`${pages}/analytics?export=1`}>
        <Icon name="arrowDown" />
        {t("analytics.export.title")}
      </ButtonLink>
      {copies ? (
        <ButtonLink
          href={`/${language}/organizers/${organizerId}/events/new?step=basics&copy=${eventId}`}
        >
          <Icon name="copy" />
          {t("studio.copyNext")}
        </ButtonLink>
      ) : null}
    </Toolbar>
  );
}

/**
 * The event's page after its end: who won, what is left to close, and what to take away. The main button is the next
 * thing to close, and the report once nothing is, or nothing can be closed by this person any more.
 */
export function WrapUp({ info, facts }: Own) {
  const { language, owner } = info;
  const { statusNow } = facts;
  const t = useTranslator(language);
  const readOnly = useReadOnly();
  const api = eventApi(info);
  const { state, reload } = useEventRead(`${api}/results`, resultsOf, api);
  const inbox = valueOf(useEventRead(`${api}/inbox`, inboxOf, api).state);
  const figures = useFigures(info);
  const { items, dialog } = useEventMenu({ info, facts });
  const results = valueOf(state);
  const closing = closingOf(results, figures, inbox);
  const step = readOnly ? REPORT : closingStep(closing.results, { owner, statusNow });
  return (
    <Stack as="section" aria-labelledby="event-title">
      <EventHead
        info={info}
        facts={facts}
        primaryReads={step === REPORT}
        primary={
          // Until the results are read, nobody knows which of its three steps it is.
          state.kind === "loading" ? undefined : (
            <StepButton info={info} step={step} variant="primary" />
          )
        }
        menu={items}
      />
      {state.kind === "loading" ? <Skeleton label={t("common.loading")} shape="figures" /> : null}
      {state.kind === "failed" ? <Failed language={language} retry={() => void reload()} /> : null}
      {results === null ? null : <Winners info={info} results={results} />}
      <LastSteps info={info} rows={wrapUpOf(closing, { owner, statusNow })} />
      <TakeAway info={info} report={step !== REPORT} />
      <Totals language={language} figures={figures} />
      <ActivityChart info={info} facts={facts} now={null} />
      {dialog}
    </Stack>
  );
}
