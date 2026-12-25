"use client";

import { formatNumber, surveyResultsCsv, type Language } from "@questify/shared";
import { Awaited } from "#src/components/organizer/Awaited.tsx";
import { DrawerPart } from "#src/components/organizer/DrawerPart.tsx";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { ShareAnswers } from "#src/components/quests/ShareAnswers.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { downloadText } from "#src/lib/download-text.ts";
import { textFor } from "#src/lib/quests.ts";
import {
  surveyCsvLabels,
  surveyResultsOf,
  type SurveyQuestionResult,
  type SurveyResults,
} from "#src/lib/surveys.ts";
import { Button } from "#src/ui/Button.tsx";
import { BarRows } from "#src/ui/Charts.tsx";
import { Drawer } from "#src/ui/Drawer.tsx";
import { Muted } from "#src/ui/Feedback.tsx";
import { BulletList } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";

/** The most stars somebody can give. */
const STARS = 5;

/** What people answered to one question: how many chose what, the average they gave, or what they wrote. */
function Answers({
  language,
  question: { text, answered, choices, average, texts },
}: Readonly<{ language: Language; question: SurveyQuestionResult }>) {
  const t = useTranslator(language);
  const number = (value: number) => formatNumber(value, language);
  return (
    <DrawerPart
      title={textFor(text, language)}
      state={
        <Muted as="span">{t("quests.survey.answeredCount", { count: number(answered) })}</Muted>
      }
    >
      {choices === null ? null : (
        <BarRows
          rows={choices.map((choice) => ({
            key: choice.id,
            label: <bdi>{textFor(choice.text, language)}</bdi>,
            value: number(choice.count),
            share: answered === 0 ? 0 : choice.count / answered,
          }))}
        />
      )}
      {average === null ? null : (
        <BarRows
          rows={[
            {
              key: "average",
              label: t("surveyResults.csv.average"),
              value: `${number(average)} / ${number(STARS)}`,
              share: average / STARS,
            },
          ]}
        />
      )}
      {texts === null || texts.length === 0 ? null : (
        <BulletList>
          {texts.map((words, at) => (
            <li key={at}>
              <bdi>{words}</bdi>
            </li>
          ))}
        </BulletList>
      )}
    </DrawerPart>
  );
}

function Results({
  language,
  results: { total, questions },
}: Readonly<{ language: Language; results: SurveyResults }>) {
  const t = useTranslator(language);
  if (total === 0) {
    return <StateView art="quest-survey" title={t("editors.answers.none")} />;
  }
  return (
    <>
      <Muted>
        {t("quests.survey.total", { total: formatNumber(total, language) })}{" "}
        {t("quests.survey.namesNotShown")}
      </Muted>
      {questions.map((question) => (
        <Answers key={question.id} language={language} question={question} />
      ))}
    </>
  );
}

/**
 * What came of a survey (FR-1209, FR-1624, ADR-198): counts, averages and the newest texts, never a name; the table to
 * take away, and the speaker's link.
 */
export function AnswersDrawer({
  language,
  api,
  questId,
  title,
  close,
}: Readonly<{
  language: Language;
  api: string;
  questId: string;
  title: string;
  close: () => void;
}>) {
  const t = useTranslator(language);
  const read = useEventRead(`${api}/quests/${questId}/survey`, surveyResultsOf, api);
  const results = read.state.kind === "ready" ? read.state.value : undefined;
  return (
    <Drawer
      language={language}
      title={title}
      close={close}
      foot={
        results === undefined || results.total === 0 ? undefined : (
          <Button
            onClick={() =>
              downloadText(
                "survey-results.csv",
                surveyResultsCsv(results, language, surveyCsvLabels(t)),
              )
            }
          >
            {t("surveyResults.export")}
          </Button>
        )
      }
    >
      <Awaited language={language} read={read}>
        {results === undefined ? null : <Results language={language} results={results} />}
      </Awaited>
      <ShareAnswers language={language} api={api} questId={questId} />
    </Drawer>
  );
}
