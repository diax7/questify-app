"use client";

import {
  formatNumber,
  joinList,
  termFor,
  type Language,
  type ReportSurvey,
} from "@questify/shared";
import type { ReactNode } from "react";
import { Foot } from "#src/components/report/FirstSheet.tsx";
import styles from "#src/components/report/report.module.css";
import { useTold } from "#src/components/report/use-told.ts";
import { useEventTerms, useTranslator } from "#src/components/TermsScope.tsx";
import { sourceRows } from "#src/lib/analytics.ts";
import { directionOf } from "#src/lib/language.ts";
import { textFor } from "#src/lib/quests.ts";
import { tablesOf, type Paper, type Sources } from "#src/lib/report-sheet.ts";
import { toldOf } from "#src/lib/told.ts";

type Cell = string | null | undefined;

/** One table under its name: the first column says what a row is about, the others count. */
function Table({
  title,
  heads,
  rows,
  more = null,
  words = false,
}: Readonly<{
  title: string;
  /** The heads of the columns after the first. */
  heads: readonly string[];
  rows: readonly Readonly<{ key: string; name: string; cells: readonly Cell[] }>[];
  /** The line after the last row that fits. */
  more?: ReactNode;
  /** The second column holds words too, so it is read from its beginning like the first. */
  words?: boolean;
}>) {
  return rows.length === 0 ? null : (
    <table className={styles.table} data-columns={heads.length} data-words={words ? "" : undefined}>
      <thead>
        <tr>
          <th scope="col">{title}</th>
          {heads.map((head) => (
            <th key={head} scope="col">
              {head}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(({ key, name, cells }) => (
          <tr key={key}>
            <th scope="row">
              <bdi>{name}</bdi>
            </th>
            {cells.map((cell, at) => (
              <td key={heads[at]}>
                <bdi>{cell}</bdi>
              </td>
            ))}
          </tr>
        ))}
        {more === null ? null : (
          <tr>
            <td colSpan={heads.length + 1}>{more}</td>
          </tr>
        )}
      </tbody>
    </table>
  );
}

type Part = Readonly<{ language: Language; sources: Sources }>;

/** Everything that was counted for the event as a whole. */
function AllNumbers({ language, sources, paper }: Part & Readonly<{ paper: Paper }>) {
  const t = useTranslator(language);
  const count = useTold(language);
  const currency = termFor(useEventTerms().currency, language);
  const { earned, spent } = sources.report.headline;
  const { joined, tookPart, percent, cameBack } = paper.people;
  const share = percent === null ? "" : ` (${formatNumber(percent, language)}%)`;
  const figures: readonly (readonly [string, string])[] = [
    [t("studio.joined"), count(joined)],
    [t("office.tookPart"), `${count(tookPart)}${share}`],
    [t("analytics.returning"), count(cameBack)],
    [t("studio.done"), count(paper.done)],
    [t("analytics.earned", { currency }), formatNumber(earned, language)],
    [t("analytics.spent", { currency }), formatNumber(spent, language)],
    [t("office.prizesCollected"), count(paper.collected)],
  ];
  return (
    <Table
      title={t("report.numbers")}
      heads={[""]}
      rows={figures.map(([name, value]) => ({ key: name, name, cells: [value] }))}
    />
  );
}

/** How people came in. */
function JoinedBy({ language, sources }: Part) {
  const t = useTranslator(language);
  const count = useTold(language);
  const rows = sourceRows(sources.participation.sources);
  const shown = toldOf(rows.map((row) => row.count));
  return (
    <Table
      title={t("analytics.sources")}
      heads={[""]}
      rows={rows.map(({ key }, at) => ({
        key,
        name: t(`analytics.source.${key}`),
        cells: [count(shown[at] ?? null)],
      }))}
    />
  );
}

/** Every quest, the most finished first, and every reward. */
function QuestsAndPrizes({ language, sources }: Part) {
  const t = useTranslator(language);
  const count = useTold(language);
  const { quests, prizes } = tablesOf(sources);
  const more = (rows: number) =>
    rows === 0 ? null : t("office.andMore", { count: formatNumber(rows, language) });
  return (
    <>
      <Table
        title={t("quests.title")}
        words
        heads={[t("quests.field.category"), t("studio.menu.players"), "%"]}
        rows={quests.rows.map(({ id, name, category, done, percent }) => ({
          key: id,
          name: textFor(name, language),
          cells: [
            textFor(category, language),
            count(done),
            percent === null ? "" : `${formatNumber(percent, language)}%`,
          ],
        }))}
        more={more(quests.more)}
      />
      <Table
        title={t("analytics.group.rewards")}
        heads={[t("office.collected"), t("office.reserved"), t("office.left")]}
        rows={prizes.rows.map(({ id, name, collected, reserved, left }) => ({
          key: id,
          name: textFor(name, language),
          cells: [
            count(collected),
            count(reserved),
            left === undefined ? t("analytics.rewards.removed") : formatNumber(left, language),
          ],
        }))}
        more={more(prizes.more)}
      />
    </>
  );
}

/** What was answered to one question, in one line: written answers are counted and never quoted. */
function useAnswer(language: Language) {
  const t = useTranslator(language);
  const count = useTold(language);
  return ({ kind, average, choices, written }: ReportSurvey["questions"][number]): string => {
    if (choices !== null) {
      return joinList(
        choices.map((choice) => `${textFor(choice.text, language)}: ${count(choice.count)}`),
        language,
      );
    }
    if (kind === "rating") {
      return average === null
        ? count(null)
        : t("report.survey.average", { average: formatNumber(average, language) });
    }
    return written === null
      ? count(null)
      : t("report.survey.written", { count: formatNumber(written, language) });
  };
}

/** What the surveys brought: each one's name with its number of answers, then its questions. */
function Surveys({ language, sources: { report } }: Part) {
  const t = useTranslator(language);
  const count = useTold(language);
  const answer = useAnswer(language);
  const { surveys, moreSurveys } = report;
  return surveys.length === 0 ? null : (
    <section className={styles.surveys}>
      <h3>{t("report.surveys")}</h3>
      <dl>
        {surveys.map(({ title, responses, questions }, at) => (
          <div key={at}>
            <dt data-survey="">
              <bdi>{textFor(title, language)}</bdi>
            </dt>
            <dd>{t("report.survey.responses", { count: count(responses) })}</dd>
            {questions.map((question, index) => (
              <div key={index}>
                <dt>
                  <bdi>{textFor(question.text, language)}</bdi>
                </dt>
                <dd>{answer(question)}</dd>
              </div>
            ))}
          </div>
        ))}
      </dl>
      {moreSurveys === 0 ? null : (
        <p>{t("office.andMore", { count: formatNumber(moreSurveys, language) })}</p>
      )}
    </section>
  );
}

/** The tables behind the first sheet, on a second one (FR-1208): the organizer chooses whether it is printed. */
export function TablesSheet({ language, sources, paper }: Part & Readonly<{ paper: Paper }>) {
  const t = useTranslator(language);
  const part = { language, sources };
  return (
    <article
      className={styles.sheet}
      data-tables=""
      lang={language}
      dir={directionOf(language)}
      aria-label={t("office.tables")}
    >
      <h2>
        <bdi>{textFor(sources.report.event.name, language)}</bdi>
      </h2>
      <div className={styles.pair}>
        <AllNumbers {...part} paper={paper} />
        <JoinedBy {...part} />
      </div>
      <QuestsAndPrizes {...part} />
      <Surveys {...part} />
      <Foot language={language} report={sources.report} />
    </article>
  );
}
