"use client";

import { formatNumber } from "@questify/shared";
import { useState, type ReactNode } from "react";
import { Segments } from "#src/components/event/Choices.tsx";
import { FormCard } from "#src/components/organizer/FormCard.tsx";
import { TwoLanguages } from "#src/components/organizer/TwoLanguages.tsx";
import { QuestNumber, numberIn, type QuestPart } from "#src/components/quests/quest-part.tsx";
import { WordRows } from "#src/components/quests/WordRows.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import {
  LEAST_CHOICES,
  MOST,
  SURVEY_KINDS,
  changed,
  listIn,
  newItem,
  newQuizQuestion,
  newSurveyQuestion,
  withAnswers,
  withKind,
  withWords,
  type Item,
  type QuizQuestion,
  type SurveyQuestion,
} from "#src/lib/quest-config.ts";
import { Button } from "#src/ui/Button.tsx";
import { Checkbox } from "#src/ui/Field.tsx";
import { Icon } from "#src/ui/Icon.tsx";

const QUESTION_LIMIT = 300;

/** One question under its number: folded together with the others when a quest comes with several. */
function QuestionCard({
  part,
  question,
  at,
  open,
  remove,
  change,
  children,
}: Readonly<{
  part: QuestPart;
  question: Item;
  at: number;
  /** Whether it stands open when it appears. */
  open: boolean;
  /** Left out for the last one. */
  remove: (() => void) | undefined;
  change: (question: Partial<Item>) => void;
  children: ReactNode;
}>) {
  const { place, form, busy } = part;
  const { language } = place;
  const t = useTranslator(language);
  const { text, id } = question;
  const number = formatNumber(at + 1, language);
  const field = `question:${id}` as const;
  const blank = text.ar === undefined && text.en === undefined;
  return (
    <FormCard
      title={t("quests.quiz.question", { number })}
      brief={text[language] ?? text.ar ?? text.en}
      open={open}
      remove={
        remove && {
          label: t("quests.quiz.removeQuestion", { number }),
          disabled: busy,
          press: remove,
        }
      }
    >
      <TwoLanguages
        language={language}
        labels={{ ar: t("quests.quiz.questionAr"), en: t("quests.quiz.questionEn") }}
        texts={{ ar: text.ar ?? "", en: text.en ?? "" }}
        error={form.problem(field, blank)}
        limit={QUESTION_LIMIT}
        disabled={busy}
        leave={form.checked.leave(field)}
        change={(lang, value) => change({ text: withWords(text, lang, value) })}
      />
      {children}
    </FormCard>
  );
}

/** What somebody can answer; for a quiz, one of them is right. */
function Answers({
  part,
  items,
  most,
  right,
  change,
}: Readonly<{
  part: QuestPart;
  items: readonly Item[];
  most: number;
  right?: Readonly<{ id: string; choose: (id: string) => void }>;
  change: (items: readonly Item[]) => void;
}>) {
  const t = useTranslator(part.place.language);
  return (
    <WordRows
      part={part}
      label={t("quests.vote.options")}
      nameOf={(number) => t("quests.quiz.rightChoice", { number })}
      fieldOf={(id) => `choice:${id}`}
      items={items}
      least={LEAST_CHOICES}
      most={most}
      addLabel={t("quests.vote.addOption")}
      removeLabel={(number) => t("quests.vote.removeOption", { number })}
      make={newItem}
      {...(right === undefined ? {} : { right })}
      change={change}
    />
  );
}

/** The questions of a quiz or a survey, one after the other, and one more. */
function QuestionList<One extends Item>({
  part,
  make,
  body,
}: Readonly<{
  part: QuestPart;
  make: () => One;
  /** What is asked for beside the question's own words. */
  body: (question: One, change: (next: One) => void) => ReactNode;
}>) {
  const { place, form, busy } = part;
  const t = useTranslator(place.language);
  const { config } = form.draft;
  const questions = listIn<One>(config, "questions");
  // Those that came with the quest; a question that is added stands open.
  const [came] = useState(() => new Set(questions.map(({ id }) => id)));
  const save = (next: readonly One[]) => form.configure({ ...config, questions: next });
  return (
    <>
      {questions.map((question, at) => (
        <QuestionCard
          key={question.id}
          part={part}
          question={question}
          at={at}
          open={came.size === 1 || !came.has(question.id)}
          remove={
            questions.length === 1
              ? undefined
              : () => save(questions.filter(({ id }) => id !== question.id))
          }
          change={(patch) => save(changed<Item>(questions, question.id, patch) as readonly One[])}
        >
          {body(question, (next) =>
            save(questions.map((one) => (one.id === question.id ? next : one))),
          )}
        </QuestionCard>
      ))}
      {questions.length >= MOST.questions ? null : (
        <div>
          <Button size="sm" disabled={busy} onClick={() => save([...questions, make()])}>
            <Icon name="plus" />
            {t("quests.quiz.addQuestion")}
          </Button>
        </div>
      )}
    </>
  );
}

/** A quiz (T-302): its questions, each with one right answer, and how long there is for one of them. */
export function QuizFields(part: QuestPart) {
  const { place, form } = part;
  const t = useTranslator(place.language);
  const { config } = form.draft;
  return (
    <>
      <QuestionList<QuizQuestion>
        part={part}
        make={newQuizQuestion}
        body={(question, change) => (
          <Answers
            part={part}
            items={question.choices}
            most={MOST.answers}
            right={{ id: question.right, choose: (right) => change({ ...question, right }) }}
            change={(choices) => change(withAnswers(question, choices))}
          />
        )}
      />
      <QuestNumber
        part={part}
        field="timer"
        label={t("editors.quest.timer")}
        placeholder={t("editors.quest.noTimer")}
        value={numberIn(config, "timerSeconds")}
        change={(seconds) =>
          form.configure({ ...config, timerSeconds: Number.isNaN(seconds) ? null : seconds })
        }
      />
    </>
  );
}

/** What one question of a survey takes for an answer. */
function SurveyAnswer({
  part,
  question,
  change,
}: Readonly<{
  part: QuestPart;
  question: SurveyQuestion;
  change: (question: SurveyQuestion) => void;
}>) {
  const t = useTranslator(part.place.language);
  return (
    <>
      <Segments
        legend={t("quests.survey.kind")}
        options={SURVEY_KINDS.map((kind) => ({
          value: kind,
          label: t(`quests.survey.kind.${kind}`),
        }))}
        value={question.kind}
        disabled={part.busy}
        change={(kind) => change(withKind(question, kind))}
      />
      {question.kind === "choice" ? (
        <Answers
          part={part}
          items={question.choices ?? []}
          most={MOST.choices}
          change={(choices) => change({ ...question, choices })}
        />
      ) : null}
      <Checkbox
        label={t("quests.survey.required")}
        checked={question.required}
        disabled={part.busy}
        onChange={({ target }) => change({ ...question, required: target.checked })}
      />
    </>
  );
}

/** A survey (T-303, ADR-198): questions without a right answer. */
export function SurveyFields(part: QuestPart) {
  return (
    <QuestionList<SurveyQuestion>
      part={part}
      make={newSurveyQuestion}
      body={(question, change) => <SurveyAnswer part={part} question={question} change={change} />}
    />
  );
}
