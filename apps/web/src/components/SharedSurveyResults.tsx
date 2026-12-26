"use client";

import {
  formatNumber,
  sharedSurveyResultsSchema,
  type Language,
  type SharedSurveyResults as Results,
} from "@questify/shared";
import { useState } from "react";
import { DeadLink, LinkWaits } from "#src/components/public/LinkStates.tsx";
import { translatorFor } from "#src/lib/language.ts";
import { requestJson } from "#src/lib/post-json.ts";
import { textFor } from "#src/lib/quests.ts";
import { waitIn } from "#src/lib/retry-after.ts";
import { tokenFromHash } from "#src/lib/survey-links.ts";
import { useFocusNew } from "#src/lib/use-focus-new.ts";
import { useFragmentLink, useReadLink, type FragmentLink } from "#src/lib/use-fragment-link.ts";
import { BarRows } from "#src/ui/Charts.tsx";
import { Failed } from "#src/ui/Failed.tsx";
import { Muted } from "#src/ui/Feedback.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { BulletList, Section } from "#src/ui/Section.tsx";
import { Skeleton } from "#src/ui/Skeleton.tsx";
import { StateView } from "#src/ui/StateView.tsx";

type State =
  | Readonly<{ kind: "reading" | "missing" | "unavailable" | "failed" }>
  | Readonly<{ kind: "throttled"; wait: number | null }>
  | Readonly<{ kind: "found"; results: Results }>;

type Question = Results["questions"][number];

function stateOf(result: Awaited<ReturnType<typeof requestJson>>): State {
  if (result.ok) {
    const parsed = sharedSurveyResultsSchema.safeParse(result.body);
    return parsed.success ? { kind: "found", results: parsed.data } : { kind: "failed" };
  }
  if (result.status === 404) return { kind: "unavailable" };
  if (result.status === 429) return { kind: "throttled", wait: waitIn(result.body) };
  return { kind: "failed" };
}

/** One question's answers: how many chose what, the average of a rating, or the texts people wrote. */
function Answers({ language, question }: Readonly<{ language: Language; question: Question }>) {
  const t = translatorFor(language);
  return (
    <Section look="section" title={<span dir="auto">{textFor(question.text, language)}</span>}>
      <Muted>
        {t("quests.survey.answeredCount", { count: formatNumber(question.answered, language) })}
      </Muted>
      {question.choices === null ? null : (
        <BarRows
          rows={question.choices.map((choice) => ({
            key: choice.id,
            label: <span dir="auto">{textFor(choice.text, language)}</span>,
            value: formatNumber(choice.count, language),
            share: question.answered === 0 ? 0 : choice.count / question.answered,
          }))}
        />
      )}
      {question.average === null ? null : (
        <p>{t("quests.survey.average", { average: formatNumber(question.average, language) })}</p>
      )}
      {question.texts === null || question.texts.length === 0 ? null : (
        <BulletList>
          {question.texts.map((text, index) => (
            <li key={`${question.id}-${index}`} dir="auto">
              {text}
            </li>
          ))}
        </BulletList>
      )}
    </Section>
  );
}

function Found({ language, results }: Readonly<{ language: Language; results: Results }>) {
  const t = translatorFor(language);
  const hidden = results.questions.reduce((sum, question) => sum + (question.hiddenTexts ?? 0), 0);
  return (
    <>
      <PageHeader
        title={
          <span dir="auto" data-testid="shared-survey-quest">
            {textFor(results.quest, language)}
          </span>
        }
        meta={
          <>
            <span dir="auto">{textFor(results.event, language)}</span>
            <span>
              {t("quests.survey.total", { total: formatNumber(results.total, language) })}
            </span>
            <span>{t("quests.survey.namesNotShown")}</span>
          </>
        }
      />
      {results.total === 0 ? (
        <StateView art="quest-survey" title={t("visit.noAnswers")} />
      ) : (
        results.questions.map((question) => (
          <Answers key={question.id} language={language} question={question} />
        ))
      )}
      {hidden === 0 ? null : (
        <Muted>{t("surveyShared.hidden", { count: formatNumber(hidden, language) })}</Muted>
      )}
    </>
  );
}

/**
 * The speaker's page (T-508, FR-1210, ADR-376 (5)): one survey quest's results, opened by a link whose token is in the
 * fragment, so no server log or `Referer` has it. The token is sent in a body to the public door; the page keeps it
 * in the address so a reload works. It shows counts, averages and text answers, never a name.
 */
export function SharedSurveyResults({ language }: Readonly<{ language: Language }>) {
  const link = useFragmentLink(tokenFromHash, "retain");
  return link === null ? (
    <Reading language={language} />
  ) : (
    <SurveyLink key={link.id} language={language} link={link} />
  );
}

const Reading = ({ language }: Readonly<{ language: Language }>) => (
  <Skeleton label={translatorFor(language)("common.loading")} shape="list" />
);

/** What the link leads to, and the way to ask again when there was no answer. */
function useResults(link: FragmentLink) {
  const [state, setState] = useState<State>({ kind: "reading" });
  const [busy, setBusy] = useState(false);
  const read = async () => {
    const { token } = link;
    if (token === undefined) {
      setState({ kind: "missing" });
      return;
    }
    setBusy(true);
    const result = await requestJson("POST", "/v1/public/survey-results", { token });
    if (!link.isCurrent()) return;
    setBusy(false);
    setState(stateOf(result));
  };
  useReadLink(link, () => void read());
  return { state, busy, again: () => void read() };
}

function SurveyLink({ language, link }: Readonly<{ language: Language; link: FragmentLink }>) {
  const t = translatorFor(language);
  const { state, busy, again } = useResults(link);
  useFocusNew(state.kind);
  switch (state.kind) {
    case "reading":
      return <Reading language={language} />;
    case "found":
      return <Found language={language} results={state.results} />;
    case "throttled":
      return (
        <LinkWaits
          language={language}
          why={t("surveyShared.throttled")}
          wait={state.wait}
          busy={busy}
          again={again}
        />
      );
    case "failed":
      return <Failed size="page" language={language} retry={again} busy={busy} />;
    case "missing":
    case "unavailable":
      return (
        <DeadLink
          language={language}
          title={t("surveyShared.title")}
          why={t(`surveyShared.${state.kind}`)}
        />
      );
  }
}
