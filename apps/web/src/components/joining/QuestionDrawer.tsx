"use client";

import {
  formatNumber,
  JOIN_OPTION_MAX,
  JOIN_OPTION_MIN,
  joinFieldKindKey,
  joinFieldLabel,
  type Language,
} from "@questify/shared";
import { Segments } from "#src/components/event/Choices.tsx";
import type { JoinForm } from "#src/components/joining/RuleDrawers.tsx";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { TwoLanguages } from "#src/components/organizer/TwoLanguages.tsx";
import { useSteps, type SendStep } from "#src/components/organizer/use-steps.ts";
import { useTyped } from "#src/components/organizer/use-typed.ts";
import { WordRows } from "#src/components/quests/WordRows.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import {
  kindsLeft,
  newQuestion,
  QUESTION_LENGTH,
  questionProblems,
  questionTyped,
  withQuestion,
  wrongChoices,
  type QuestionPart,
  type QuestionTyped,
} from "#src/lib/join-questions.ts";
import type { JoinField } from "#src/lib/joining.ts";
import { newItem } from "#src/lib/quest-config.ts";
import { Checkbox } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { InfoTip } from "#src/ui/InfoTip.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";

/** The question as it is typed, and what is wrong with it in words. */
function useQuestionForm(language: Language, first: () => QuestionTyped) {
  const t = useTranslator(language);
  const form = useTyped<QuestionTyped, QuestionPart>(first, questionProblems);
  const says = (part: QuestionPart) => {
    if (part === "words") {
      return t("office.writeQuestion");
    }
    const wrong = wrongChoices(form.typed.choices).get(part.slice("choice:".length));
    return t(wrong === "same" ? "office.otherChoice" : "office.writeChoice");
  };
  return {
    ...form,
    problem: (part: QuestionPart, empty = true): string | undefined =>
      form.shows(part, empty) ? says(part) : undefined,
  };
}

type Part = Readonly<{
  language: Language;
  form: ReturnType<typeof useQuestionForm>;
  busy: boolean;
}>;

/** The answers to choose from, each in one language or both. */
function Choices({ language, form, busy }: Part) {
  const t = useTranslator(language);
  const number = (value: number) => formatNumber(value, language);
  return (
    <WordRows
      part={{ place: { language }, busy, form: { problem: form.problem, checked: form } }}
      label={t("joinFields.choice")}
      nameOf={(at) =>
        t(language === "ar" ? "joinFields.optionAr" : "joinFields.optionEn", { number: number(at) })
      }
      fieldOf={(id): QuestionPart => `choice:${id}`}
      items={form.typed.choices}
      least={JOIN_OPTION_MIN}
      most={JOIN_OPTION_MAX}
      limit={QUESTION_LENGTH}
      addLabel={t("joinFields.addOption")}
      removeLabel={() => t("joinFields.removeOption")}
      make={newItem}
      change={(choices) => form.set({ choices })}
    />
  );
}

/** An organizer's own question: its words, and whether the answer is written or chosen from a list (ADR-171). */
function Own(part: Part) {
  const { language, form, busy } = part;
  const t = useTranslator(language);
  const { typed, set, problem, leave } = form;
  return (
    <>
      <TwoLanguages
        language={language}
        labels={{ ar: t("quests.quiz.questionAr"), en: t("quests.quiz.questionEn") }}
        texts={{ ar: typed.ar, en: typed.en }}
        error={problem("words")}
        limit={QUESTION_LENGTH}
        disabled={busy}
        leave={leave("words")}
        change={(lang, text) => set({ [lang]: text })}
      />
      <Checkbox
        checked={typed.listed}
        disabled={busy}
        onChange={({ target }) => set({ listed: target.checked })}
        label={t("joinFields.choice")}
        info={
          <InfoTip label={t("common.info")}>
            {t("joinFields.choiceHint", {
              min: formatNumber(JOIN_OPTION_MIN, language),
              max: formatNumber(JOIN_OPTION_MAX, language),
            })}
          </InfoTip>
        }
      />
      {typed.listed ? <Choices {...part} /> : null}
    </>
  );
}

/** A question people answer when they join (FR-129): one of the usual ones, or the organizer's own. */
export function QuestionDrawer({
  language,
  api,
  setup,
  question,
  menu,
  close,
  done,
}: JoinForm &
  Readonly<{
    /** Null for a new one. What it asks for is chosen once: its answers were given to that. */
    question: JoinField | null;
    menu: MenuItems;
  }>) {
  const t = useTranslator(language);
  const kinds = kindsLeft(setup.fields);
  const form = useQuestionForm(language, () =>
    question === null ? newQuestion(kinds[0] ?? "custom") : questionTyped(question),
  );
  const { typed, set } = form;
  const { busy, taken, save } = useSteps(language, api, done);
  const steps = async (send: SendStep) => {
    const payload = withQuestion(setup, question, typed);
    const answer = await send({ method: "PUT", path: "/join/fields", payload });
    return answer === null
      ? null
      : t(question === null ? "office.questionAdded" : "studio.toast.saved");
  };
  const send = async (sheet: HTMLFormElement) => {
    form.send();
    if (!form.right || !(await save(steps))) {
      focusFirst(sheet);
    }
  };
  return (
    <FormDrawer
      language={language}
      title={question === null ? t("office.newQuestion") : joinFieldLabel(question, language)}
      menu={menu}
      action={t(question === null ? "office.addQuestion" : "studio.save.save")}
      busy={busy}
      unsaved={form.dirty && !taken}
      close={close}
      send={(sheet) => void send(sheet)}
    >
      {question === null ? (
        <Segments
          legend={t("office.question")}
          options={kinds.map((value) => ({
            value,
            label: t(value === "custom" ? "office.ownQuestion" : joinFieldKindKey(value)),
          }))}
          value={typed.kind}
          disabled={busy}
          change={(kind) => set({ kind })}
        />
      ) : null}
      {typed.kind === "custom" ? <Own language={language} form={form} busy={busy} /> : null}
      <Checkbox
        checked={typed.required}
        disabled={busy}
        onChange={({ target }) => set({ required: target.checked })}
        label={t("joinFields.required")}
      />
    </FormDrawer>
  );
}
