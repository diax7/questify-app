"use client";

import {
  REPORT_KINDS,
  formatNumber,
  joinList,
  type FlagEvent,
  type Language,
  type ReportKind,
  type ReportTarget,
} from "@questify/shared";
import { Answer } from "#src/components/console/Answer.tsx";
import styles from "#src/components/console/console.module.css";
import {
  FLAGS_API,
  FLAG_KIND_KEYS,
  dueText,
  inLanguage,
  queuePath,
  readFlags,
  readQueue,
  snapshotLabel,
  targetPage,
} from "#src/lib/console-reports.ts";
import { momentText } from "#src/lib/console-today.ts";
import { translatorFor } from "#src/lib/language.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import { useNow } from "#src/lib/use-now.ts";
import { Badge } from "#src/ui/Feedback.tsx";
import { Select } from "#src/ui/Field.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { Facts, List, ListRow } from "#src/ui/ListRow.tsx";
import { ListToolbar, NoMatch, SEARCH_FROM, useListFilter } from "#src/ui/ListToolbar.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";

type Speaks = Readonly<{ language: Language }>;

/** What it is, where and whose, how many reported it and since when. */
function targetFacts(
  { event, firstAt, kind, reports }: ReportTarget,
  now: number | null,
  language: Language,
): (string | null)[] {
  const t = translatorFor(language);
  return [
    t(`reports.kind.${kind}`),
    t("console.reports.count", { count: formatNumber(reports, language) }),
    event === null || kind === "event" ? null : inLanguage(event.name, language),
    event?.organizer ?? null,
    now === null ? null : t("console.reports.since", { time: momentText(firstAt, now, language) }),
  ];
}

/** One reported thing. When its answer is due stands in a column of its own, stronger once that time is past. */
function TargetRow({
  language,
  row,
  now,
}: Speaks & Readonly<{ row: ReportTarget; now: number | null }>) {
  const t = translatorFor(language);
  const due = now === null ? null : dueText(row.dueAt, now, language);
  return (
    <ListRow
      language={language}
      title={snapshotLabel(row.snapshot, language) || t("reports.untitled")}
      href={targetPage(language, row.kind, row.targetId)}
      state={row.urgent ? <Badge tone="danger">{t("console.reports.urgent")}</Badge> : undefined}
      facts={targetFacts(row, now, language)}
      figure={due?.late === true ? <span className={styles.late}>{due.text}</span> : due?.text}
    />
  );
}

/** One kind of thing only. The API filters, because it answers the hundred most pressing and no more. */
function KindFilter({
  language,
  kind,
  choose,
}: Speaks & Readonly<{ kind: ReportKind | ""; choose: (kind: string) => void }>) {
  const t = translatorFor(language);
  return (
    <Select
      aria-label={t("console.reports.kind")}
      value={kind}
      onChange={(chosen) => choose(chosen.target.value)}
    >
      <option value="">{t("console.reports.allKinds")}</option>
      {REPORT_KINDS.map((one) => (
        <option key={one} value={one}>
          {t(`reports.kind.${one}`)}
        </option>
      ))}
    </Select>
  );
}

/**
 * Questify's moderation queue (T-705b, FR-1404; T-701b, FR-1732): one row per reported thing, urgent first (a report
 * from a live event), then the earliest due. The API writes down every look, with counts only.
 */
export function ReportsPage({ language }: Speaks) {
  const t = translatorFor(language);
  const now = useNow();
  const list = useListFilter();
  const kind = REPORT_KINDS.find((one) => one === list.show) ?? "";
  const read = useConsoleRead(queuePath(kind), readQueue);
  const { state } = read;
  const total = state.kind === "ready" ? state.value.total : 0;
  return (
    <Stack>
      <PageHeader
        title={t("console.reports.title")}
        info={infoTip(t, "console.reports.intro")}
        meta={
          state.kind === "ready" && total > 0 ? (
            <Facts
              facts={[
                t("console.reports.total", { count: formatNumber(total, language) }),
                t("console.reports.urgentTotal", {
                  count: formatNumber(state.value.urgentTotal, language),
                }),
              ]}
            />
          ) : null
        }
      />
      {total >= SEARCH_FROM || kind !== "" ? (
        <ListToolbar
          language={language}
          list={list}
          total={0}
          action={
            <KindFilter
              language={language}
              kind={kind}
              choose={(chosen) => list.setShow(chosen === "" ? "all" : chosen)}
            />
          }
        />
      ) : null}
      <Answer language={language} read={read}>
        {({ targets }) => {
          if (targets.length > 0) {
            return (
              <List label={t("console.reports.title")}>
                {targets.map((row) => (
                  <TargetRow
                    key={`${row.kind}:${row.targetId}`}
                    language={language}
                    row={row}
                    now={now}
                  />
                ))}
              </List>
            );
          }
          return kind === "" ? (
            <StateView art="guide-sleep" title={t("console.reports.empty")} />
          ) : (
            <NoMatch language={language} list={list} />
          );
        }}
      </Answer>
    </Stack>
  );
}

/** One event with open cases: how many stand in a column of their own. */
function FlagsRow({
  language,
  row,
  now,
}: Speaks & Readonly<{ row: FlagEvent; now: number | null }>) {
  const t = translatorFor(language);
  return (
    <ListRow
      language={language}
      title={inLanguage(row.name, language)}
      href={`/${language}/console/events/${row.eventId}`}
      state={
        row.suspended ? <Badge tone="danger">{t("console.flags.suspended")}</Badge> : undefined
      }
      facts={[
        joinList(
          row.kinds.map((one) => t(FLAG_KIND_KEYS[one])),
          language,
        ),
        row.organizer,
        now === null
          ? null
          : t("console.reports.since", { time: momentText(row.oldestAt, now, language) }),
      ]}
      figure={t("console.flags.open", { count: formatNumber(row.open, language) })}
    />
  );
}

/**
 * Open cases across events that somebody has to look at (T-705b, FR-1404), one row per event, the oldest first. The
 * event's own team settles them; its page here is where support access to it opens.
 */
export function FlagsPage({ language }: Speaks) {
  const t = translatorFor(language);
  const now = useNow();
  const read = useConsoleRead(FLAGS_API, readFlags);
  return (
    <Stack>
      <PageHeader title={t("hq.queue.flags")} info={infoTip(t, "hq.flags.info")} />
      <Answer language={language} read={read}>
        {({ events }) =>
          events.length === 0 ? (
            <StateView art="guide-sleep" title={t("console.flags.empty")} />
          ) : (
            <List label={t("hq.queue.flags")}>
              {events.map((row) => (
                <FlagsRow key={row.eventId} language={language} row={row} now={now} />
              ))}
            </List>
          )
        }
      </Answer>
    </Stack>
  );
}
