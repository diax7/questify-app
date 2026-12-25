"use client";

import {
  DAILY_LANGUAGES,
  formatNumber,
  type AdminDailyQuestion,
  type DailyLanguage,
  type Language,
} from "@questify/shared";
import { useEffect, useRef, useState } from "react";
import { Answer } from "#src/components/console/Answer.tsx";
import styles from "#src/components/console/daily.module.css";
import { Answers } from "#src/components/console/DailyParts.tsx";
import { LongList } from "#src/components/console/LongList.tsx";
import { Part } from "#src/components/console/Parts.tsx";
import { useSaving } from "#src/components/console/use-saving.ts";
import { DrawerPart } from "#src/components/organizer/DrawerPart.tsx";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import {
  API,
  LANGUAGE_NAME_KEY,
  hasStarted,
  periodText,
  refusalOf,
  textIn,
} from "#src/lib/console-daily.ts";
import {
  BLANK_QUESTION,
  MAX_OPTIONS,
  MIN_OPTIONS,
  questionBodyOf,
  questionDraftOf,
  questionGaps,
  questionGroupOf,
  type QuestionDraft,
} from "#src/lib/console-daily-forms.ts";
import { findsText } from "#src/lib/find-text.ts";
import { isolate, translatorFor } from "#src/lib/language.ts";
import type { Daily } from "#src/lib/use-daily-console.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Drawer } from "#src/ui/Drawer.tsx";
import { Badge, ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import { Field, FieldGroup, Input, Textarea } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { Icon } from "#src/ui/Icon.tsx";
import { IconButton } from "#src/ui/IconControl.tsx";
import { ListRow } from "#src/ui/ListRow.tsx";
import { ListToolbar, NoMatch, useListFilter } from "#src/ui/ListToolbar.tsx";
import { StateView } from "#src/ui/StateView.tsx";
import { Prose } from "#src/ui/Text.tsx";
import { useToast } from "#src/ui/Toast.tsx";

type Speaks = Readonly<{ language: Language }>;

const DIRECTION = { ar: "rtl", en: "ltr" } as const;
const PROMPT = { ar: "promptAr", en: "promptEn" } as const;
const PROMPT_LABEL = {
  ar: "console.daily.field.promptAr",
  en: "console.daily.field.promptEn",
} as const;
const OPTION_LABEL = {
  ar: "console.daily.field.optionAr",
  en: "console.daily.field.optionEn",
} as const;

/** What is written of a question, which of its texts are missing, and its save. */
function useQuestion(
  language: Language,
  question: AdminDailyQuestion | null,
  done: (path: string) => void,
) {
  const t = translatorFor(language);
  const [kept] = useState(() => (question === null ? BLANK_QUESTION : questionDraftOf(question)));
  const [draft, setDraft] = useState<QuestionDraft>(kept);
  const [sent, setSent] = useState(false);
  const path = question === null ? "/questions" : `/questions/${question.id}`;
  const { busy, taken, save } = useSaving(
    language,
    () => done(path),
    (body) => {
      const refusal = refusalOf(body);
      return refusal === undefined ? undefined : t(refusal.key, refusal.params);
    },
  );
  return {
    draft,
    /** The texts that are still missing, once somebody has tried to save. */
    gaps: sent ? questionGaps(draft) : [],
    busy,
    unsaved: !taken && JSON.stringify(draft) !== JSON.stringify(kept),
    change: (part: Partial<QuestionDraft>) => setDraft({ ...draft, ...part }),
    send: (form: HTMLFormElement) => {
      const checked = questionBodyOf(draft);
      if (!checked.ok) {
        setSent(true);
        focusFirst(form);
        return;
      }
      const method = question === null ? "POST" : "PUT";
      void save([{ method, path: `${API}${path}`, payload: checked.body }]);
    },
  };
}

type Form = ReturnType<typeof useQuestion>;

/** One answer: whether it is the right one, its words in both languages, and the way to take it out. */
function Option({
  language,
  at,
  name,
  form: { draft, gaps, busy, change },
  remove,
}: Speaks & Readonly<{ at: number; name: string; form: Form; remove: (() => void) | undefined }>) {
  const t = translatorFor(language);
  const n = formatNumber(at + 1, language);
  const place = String(at + 1);
  const write = (lang: DailyLanguage, text: string) =>
    change({
      options: draft.options.map((option, index) =>
        index === at ? { ...option, [lang]: text } : option,
      ),
    });
  return (
    <li className={styles.option}>
      <label className={styles.mark}>
        <input
          type="radio"
          name={name}
          aria-label={t("liveOps.rowAction", {
            action: t("console.daily.field.answer"),
            name: t("console.daily.optionN", { n }),
          })}
          checked={draft.answer === place}
          disabled={busy}
          onChange={() => change({ answer: place })}
        />
        <Icon name="check" />
      </label>
      <div className={styles.texts}>
        {DAILY_LANGUAGES.map((lang) => (
          <Input
            key={lang}
            dir={DIRECTION[lang]}
            lang={lang}
            maxLength={120}
            aria-label={t(OPTION_LABEL[lang], { n })}
            placeholder={t(LANGUAGE_NAME_KEY[lang])}
            {...(gaps.includes(`${at}-${lang}`)
              ? { "aria-invalid": true, "aria-describedby": `${name}-missing` }
              : {})}
            value={draft.options[at]?.[lang] ?? ""}
            readOnly={busy}
            onChange={(typed) => write(lang, typed.target.value)}
          />
        ))}
      </div>
      {remove === undefined ? (
        <span />
      ) : (
        <IconButton
          icon="trash"
          label={t("console.daily.removeOption", { n })}
          disabled={busy}
          onClick={remove}
        />
      )}
    </li>
  );
}

/** The two to four answers. One that is added has the focus in it; after one is taken out the button to add has it. */
function Options({ language, name, form }: Speaks & Readonly<{ name: string; form: Form }>) {
  const t = translatorFor(language);
  const { draft, gaps, busy, change } = form;
  const list = useRef<HTMLUListElement>(null);
  const adds = useRef<HTMLButtonElement>(null);
  const count = draft.options.length;
  const shown = useRef(count);
  useEffect(() => {
    if (count > shown.current) {
      list.current?.querySelector<HTMLElement>("li:last-child input:not([type='radio'])")?.focus();
    } else if (count < shown.current) {
      adds.current?.focus();
    }
    shown.current = count;
  }, [count]);
  const remove = (at: number) => {
    const right = Number(draft.answer);
    change({
      options: draft.options.filter((_, index) => index !== at),
      answer: String(right > at + 1 || right === count ? right - 1 : right),
    });
  };
  const missing = gaps.some((gap) => gap !== PROMPT.ar && gap !== PROMPT.en);
  return (
    <FieldGroup legend={t("hq.daily.options")}>
      <ul ref={list} className={styles.options}>
        {draft.options.map((_, at) => (
          <Option
            // The answers have no names of their own; every field shows what the draft holds.
            // oxlint-disable-next-line react/no-array-index-key
            key={at}
            language={language}
            at={at}
            name={name}
            form={form}
            remove={count > MIN_OPTIONS ? () => remove(at) : undefined}
          />
        ))}
      </ul>
      {missing ? (
        <p id={`${name}-missing`} role="alert" className={styles.error}>
          {t("hq.daily.both")}
        </p>
      ) : null}
      {count < MAX_OPTIONS ? (
        <Button
          ref={adds}
          size="sm"
          disabled={busy}
          onClick={() => change({ options: [...draft.options, { ar: "", en: "" }] })}
        >
          {t("console.daily.addOption")}
        </Button>
      ) : null}
    </FieldGroup>
  );
}

/** A new question, or one that no player has got yet. */
function QuestionForm({
  language,
  question,
  close,
  done,
}: Speaks &
  Readonly<{
    question: AdminDailyQuestion | null;
    close: () => void;
    done: (path: string) => void;
  }>) {
  const t = translatorFor(language);
  const form = useQuestion(language, question, done);
  return (
    <FormDrawer
      language={language}
      title={t(question === null ? "console.daily.newQuestion" : "hq.daily.editQuestion")}
      action={t("console.daily.saveQuestion")}
      busy={form.busy}
      unsaved={form.unsaved}
      close={close}
      send={form.send}
    >
      {DAILY_LANGUAGES.map((lang) => (
        <Field
          key={lang}
          label={t(PROMPT_LABEL[lang])}
          error={form.gaps.includes(PROMPT[lang]) ? t("hq.daily.both") : undefined}
        >
          <Textarea
            dir={DIRECTION[lang]}
            lang={lang}
            rows={2}
            maxLength={300}
            value={form.draft[PROMPT[lang]]}
            readOnly={form.busy}
            onChange={(typed) =>
              form.change({ [PROMPT[lang]]: typed.target.value.replaceAll(/\s*\n\s*/g, " ") })
            }
          />
        </Field>
      ))}
      <Options language={language} name={question?.id ?? "new"} form={form} />
    </FormDrawer>
  );
}

const scheduled = ({ scheduledOn }: AdminDailyQuestion, language: Language): string | null =>
  scheduledOn === null ? null : periodText(scheduledOn, scheduledOn, language);

/** A question players had, or one that is retired: it is only read. */
function QuestionRead({
  language,
  question,
  close,
}: Speaks & Readonly<{ question: AdminDailyQuestion; close: () => void }>) {
  const t = translatorFor(language);
  const date = scheduled(question, language);
  return (
    <Drawer
      language={language}
      title={<bdi>{textIn(question.prompt, language)}</bdi>}
      state={
        <Badge>
          {question.status === "retired" || date === null
            ? t("console.daily.status.retired")
            : t("console.daily.scheduledFor", { date: isolate(date) })}
        </Badge>
      }
      close={close}
    >
      {DAILY_LANGUAGES.map((lang) => (
        <DrawerPart key={lang} title={t(LANGUAGE_NAME_KEY[lang])}>
          <div lang={lang} dir={DIRECTION[lang]}>
            <Prose>{question.prompt[lang]}</Prose>
            <Answers language={lang} question={question} />
          </div>
        </DrawerPart>
      ))}
    </Drawer>
  );
}

const GROUPS = ["free", "used", "retired"] as const;

function QuestionRow({
  language,
  question,
  retire,
}: Speaks & Readonly<{ question: AdminDailyQuestion; retire: () => void }>) {
  const t = translatorFor(language);
  const { editing, editHref } = useDrawerAddress();
  const { id, prompt, options, answer, status } = question;
  const right = options[answer - 1];
  const free = questionGroupOf(question) === "free";
  return (
    <ListRow
      language={language}
      title={textIn(prompt, language)}
      href={editHref(id)}
      current={editing === id}
      state={status === "retired" ? <Badge>{t("console.daily.status.retired")}</Badge> : undefined}
      facts={[
        right === undefined ? null : (
          <span key="right">
            <ScreenReaderOnly>{t("console.daily.rightAnswer")}</ScreenReaderOnly>
            <span aria-hidden="true">✓ </span>
            {textIn(right, language)}
          </span>
        ),
        scheduled(question, language),
      ]}
      menu={
        free
          ? [{ label: t("console.daily.retire"), icon: "blocked", danger: true, select: retire }]
          : []
      }
    />
  );
}

/** The bank with its filters: what is free to use comes first. */
function Bank({
  language,
  questions,
  retire,
}: Speaks &
  Readonly<{
    questions: readonly AdminDailyQuestion[];
    retire: (question: AdminDailyQuestion) => void;
  }>) {
  const t = translatorFor(language);
  const filter = useListFilter();
  if (questions.length === 0) {
    return <StateView art="guide-chest" title={t("console.daily.noQuestions")} />;
  }
  const inGroup = (group: string) => questions.filter((one) => questionGroupOf(one) === group);
  const rows = (
    filter.show === "all" ? GROUPS.flatMap((group) => inGroup(group)) : inGroup(filter.show)
  ).filter(({ prompt, options }) =>
    findsText(
      filter.query,
      [prompt, ...options].flatMap(({ ar, en }) => [ar, en]),
    ),
  );
  return (
    <>
      <ListToolbar
        language={language}
        list={filter}
        total={questions.length}
        searchLabel={t("hq.daily.find")}
        filters={[
          { key: "all", label: t("studio.list.all"), count: questions.length },
          ...GROUPS.map((group) => ({
            key: group,
            label: t(`hq.daily.${group}`),
            count: inGroup(group).length,
          })),
        ]}
      />
      {rows.length === 0 ? (
        <NoMatch language={language} list={filter} />
      ) : (
        <LongList
          key={`${filter.show} ${filter.query}`}
          language={language}
          rows={rows}
          first={10}
          row={(question) => (
            <QuestionRow
              key={question.id}
              language={language}
              question={question}
              retire={() => retire(question)}
            />
          )}
        />
      )}
    </>
  );
}

/** Taking a question out of use for good, asked once. */
function useRetiring(language: Language, changed: (path: string) => Promise<void>) {
  const t = translatorFor(language);
  const { say } = useToast();
  const { send } = useChange(language, API);
  const { ask, dialog } = useConfirmation(language);
  const retire = ({ id }: AdminDailyQuestion) =>
    ask({
      title: t("console.daily.retireTitle"),
      body: t("console.daily.retireBody"),
      confirmLabel: t("console.daily.retire"),
      tone: "danger",
      run: async () => {
        const path = `/questions/${id}/retire`;
        if ((await send({ method: "POST", path })) !== null) {
          say(t("console.daily.questionRetired"));
          await changed(path);
        }
      },
    });
  return { retire, dialog };
}

/** The drawer in the address: a new question, one that can still be changed, or one that is only read. */
function OpenQuestion({
  language,
  today,
  questions,
  done,
}: Speaks &
  Readonly<{
    today: string;
    questions: readonly AdminDailyQuestion[];
    done: (path: string) => void;
  }>) {
  const { adding, editing, close } = useDrawerAddress();
  const saved = (path: string) => {
    close();
    done(path);
  };
  if (adding) {
    return <QuestionForm language={language} question={null} close={close} done={saved} />;
  }
  const question = questions.find(({ id }) => id === editing);
  if (question === undefined) {
    return null;
  }
  const { id, status, scheduledOn } = question;
  const fixed = status === "retired" || (scheduledOn !== null && hasStarted(scheduledOn, today));
  return fixed ? (
    <QuestionRead key={id} language={language} question={question} close={close} />
  ) : (
    <QuestionForm key={id} language={language} question={question} close={close} done={saved} />
  );
}

/** The question bank (FR-1733): in both languages, two to four answers, each question used once. */
export function Questions({ language, daily }: Speaks & Readonly<{ daily: Daily }>) {
  const t = translatorFor(language);
  const { say } = useToast();
  const { today, bank, changed } = daily;
  const { add } = useDrawerAddress();
  const { retire, dialog } = useRetiring(language, changed);
  return (
    <Part
      title={t("console.daily.bank")}
      action={<Button onClick={add}>{t("console.daily.newQuestion")}</Button>}
    >
      <Answer language={language} read={bank}>
        {(questions) => <Bank language={language} questions={questions} retire={retire} />}
      </Answer>
      <OpenQuestion
        language={language}
        today={today}
        questions={bank.state.kind === "ready" ? bank.state.value : []}
        done={(path) => {
          say(t("console.daily.questionSaved"));
          void changed(path);
        }}
      />
      {dialog}
    </Part>
  );
}
