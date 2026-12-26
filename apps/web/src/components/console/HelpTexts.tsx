"use client";

import {
  HELP_ANSWER_MAX,
  HELP_GROUPS,
  HELP_QUESTION_MAX,
  type HelpAdmin,
  type HelpGroup,
  type Language,
  type LayoutList,
} from "@questify/shared";
import { useRef, useState } from "react";
import { Answer } from "#src/components/console/Answer.tsx";
import { InBoth } from "#src/components/console/InBoth.tsx";
import { Order, type Placed } from "#src/components/console/Order.tsx";
import { useDocument } from "#src/components/console/use-document.ts";
import { useCalls, useReadNow, useSaving } from "#src/components/console/use-saving.ts";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import {
  BLANK_HELP,
  HELP_API,
  arrangeCalls,
  articleCall,
  checkHelp,
  helpDraftOf,
  helpFaults,
  helpIdOf,
  helpList,
  isHelpDirty,
  placeOf,
  readHelp,
  readSavedHelp,
  sameList,
  type HelpDraft,
} from "#src/lib/console-legal.ts";
import { otherLanguage, translatorFor } from "#src/lib/language.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import type { useDrawerAddress } from "#src/ui/address.tsx";
import { Field, Select, Switch } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { SaveBar } from "#src/ui/SaveBar.tsx";
import { StateView } from "#src/ui/StateView.tsx";
import { useToast } from "#src/ui/Toast.tsx";

type Speaks = Readonly<{ language: Language }>;
type Reload = () => Promise<void>;

type Editing = Speaks &
  Readonly<{
    /** Null for a new one. */
    article: HelpAdmin | null;
    rows: readonly HelpAdmin[];
    close: () => void;
    reload: Reload;
  }>;

/** Letters and numbers nobody else has, for the address of an article without an English question. */
const newMark = (): string => crypto.randomUUID().slice(0, 8);

/**
 * The words of an article being written, what is wrong with them once somebody tried to save, and the saving. A new one
 * keeps the address it was first sent to, so another press after a dropped answer does not make a second article.
 */
function useArticle({ language, article, rows, close, reload }: Editing) {
  const place = placeOf(article, rows);
  const [draft, setDraft] = useState(() => (article === null ? BLANK_HELP : helpDraftOf(article)));
  const [published, setPublished] = useState(place.published);
  const [group, setGroup] = useState(place.group);
  const [tried, setTried] = useState(false);
  const id = useRef(article?.id);
  const readNow = useReadNow(language);
  const document = useDocument(
    language,
    {
      path: HELP_API,
      read: readHelp,
      known: rows,
      renew: reload,
      api: `${HELP_API}/${article?.id ?? ""}`,
      holds: (all) => all.find((one) => one.id === article?.id),
      saved: readSavedHelp,
    },
    reload,
  );
  const { saved } = useToast();
  const { busy, taken, save } = useSaving(language, (last) => {
    close();
    if (article === null) {
      saved();
      void reload();
    } else {
      document.taken(last);
    }
  });
  const callFor = async () => {
    const now = await readNow(HELP_API, readHelp);
    if (now === undefined) {
      return null;
    }
    id.current ??= helpIdOf(draft, now, newMark());
    const call = articleCall(now, id.current, article, { draft, published, group });
    return call === null ? null : [call];
  };
  const checked = checkHelp(draft, { ...place, published, group });
  const faults = !tried || checked.ok ? {} : helpFaults(draft, checked.fields, language);
  return {
    draft,
    published,
    show: setPublished,
    group,
    sort: setGroup,
    problem: (field: keyof HelpDraft): string | undefined => {
      const key = faults[field];
      return key === undefined ? undefined : translatorFor(language)(key);
    },
    busy,
    unsaved: !taken && (isHelpDirty(article, draft) || group !== place.group),
    change: (part: Partial<HelpDraft>) => setDraft({ ...draft, ...part }),
    back: () => {
      close();
      void document.back();
    },
    send: (form: HTMLFormElement) => {
      setTried(true);
      if (checked.ok) {
        void save(callFor);
      } else {
        focusFirst(form);
      }
    },
  };
}

/** The help page puts an article without a topic with the general questions. */
const topicOf = (group: HelpGroup | null): HelpGroup => group ?? "question";

/** Where an article stands on the help page: under one of the page's own headings. */
function Topic({
  language,
  value,
  busy,
  change,
}: Speaks &
  Readonly<{ value: HelpGroup | null; busy: boolean; change: (topic: HelpGroup | null) => void }>) {
  const t = translatorFor(language);
  return (
    <Field label={t("hq.help.topic")}>
      <Select
        value={topicOf(value)}
        disabled={busy}
        onChange={({ target }) => change(HELP_GROUPS.find((one) => one === target.value) ?? null)}
      >
        {HELP_GROUPS.map((one) => (
          <option key={one} value={one}>
            {t(`visit.topic.${one}`)}
          </option>
        ))}
      </Select>
    </Field>
  );
}

/** A new article, or the words of one. Its place and whether people see it are the list's; a new one asks for the second. */
function ArticleDrawer(props: Editing) {
  const { language, article, close } = props;
  const t = translatorFor(language);
  const form = useArticle(props);
  const { draft, published, show, group, sort, problem, busy, unsaved, change, back, send } = form;
  return (
    <FormDrawer
      language={language}
      title={t(article === null ? "console.help.new" : "hq.help.edit")}
      menu={[article?.revertible === true && { label: t("hq.goBack"), icon: "undo", select: back }]}
      action={t("studio.save.save")}
      busy={busy}
      unsaved={unsaved}
      close={close}
      send={send}
    >
      <InBoth
        language={language}
        labels={{ ar: t("console.daily.field.promptAr"), en: t("console.daily.field.promptEn") }}
        value={{ ar: draft.questionAr, en: draft.questionEn }}
        errors={{ ar: problem("questionAr"), en: problem("questionEn") }}
        limit={HELP_QUESTION_MAX}
        busy={busy}
        change={({ ar, en }) => change({ questionAr: ar, questionEn: en })}
      />
      <InBoth
        language={language}
        labels={{ ar: t("hq.help.answerAr"), en: t("hq.help.answerEn") }}
        value={{ ar: draft.answerAr, en: draft.answerEn }}
        errors={{ ar: problem("answerAr"), en: problem("answerEn") }}
        limit={HELP_ANSWER_MAX}
        lines={6}
        busy={busy}
        change={({ ar, en }) => change({ answerAr: ar, answerEn: en })}
      />
      {group === undefined ? null : (
        <Topic language={language} value={group} busy={busy} change={sort} />
      )}
      {article === null ? (
        <Switch
          label={t("console.help.published")}
          checked={published}
          disabled={busy}
          onChange={(turned) => show(turned.target.checked)}
        />
      ) : null}
    </FormDrawer>
  );
}

function placedOf(
  { id, question, group }: HelpAdmin,
  language: Language,
  href: string,
): Placed<string> {
  const t = translatorFor(language);
  const other = otherLanguage(language);
  const only = question.ar === "" ? "en" : question.en === "" ? "ar" : null;
  return {
    key: id,
    title: question[language] === "" ? question[other] : question[language],
    locked: false,
    href,
    facts: [
      group === undefined ? null : t(`visit.topic.${topicOf(group)}`),
      only === null ? null : t(`hq.help.only.${only}`),
    ].filter((fact) => fact !== null),
  };
}

/** The articles in the order people read them; a switch shows or hides one, and its row opens its words. */
function Articles({
  language,
  rows,
  reload,
  editHref,
}: Speaks &
  Readonly<{ rows: readonly HelpAdmin[]; reload: Reload; editHref: (id: string) => string }>) {
  const { saved: say } = useToast();
  const saved = helpList(rows);
  /**
   * The order being made, and the saved one it began from: once that is another one, this one is over. After a save that
   * stopped halfway it goes on from whatever is saved by then (`from` is null).
   */
  const [draft, setDraft] = useState<Readonly<{
    from: LayoutList<string> | null;
    to: LayoutList<string>;
  }> | null>(null);
  const goesOn = draft !== null && (draft.from === null || sameList(draft.from, saved));
  const list = goesOn ? draft.to : saved;
  const readNow = useReadNow(language);
  const { busy, run } = useCalls(language);
  const send = () =>
    run(
      async () => {
        const now = await readNow(HELP_API, readHelp);
        return now === undefined ? null : arrangeCalls(now, saved, list);
      },
      async ({ all, taken }) => {
        if (all) {
          say();
        }
        // Also when some were taken before one was refused: what is left is still there to save.
        if (all || taken > 0) {
          await reload();
          setDraft(all ? null : { from: null, to: list });
        }
      },
    );
  return (
    <>
      <Order
        language={language}
        label={translatorFor(language)("console.legal.tab.faq")}
        items={rows.map((row) => placedOf(row, language, editHref(row.id)))}
        list={list}
        saving={busy}
        change={(to) => setDraft({ from: saved, to })}
      />
      <SaveBar
        language={language}
        unsaved={!sameList(list, saved)}
        saving={busy}
        discard={() => setDraft(null)}
        save={() => void send()}
      />
    </>
  );
}

/** The questions people ask, answered on the help page (T-707, FR-1782); one language is enough for an article. */
export function HelpTexts({
  language,
  drawer: { adding, editing, editHref, close },
}: Speaks & Readonly<{ drawer: ReturnType<typeof useDrawerAddress> }>) {
  const read = useConsoleRead(HELP_API, readHelp);
  return (
    <Answer language={language} read={read}>
      {(rows) => {
        const article = rows.find(({ id }) => id === editing) ?? null;
        return (
          <>
            {rows.length === 0 ? (
              <StateView art="guide-read" title={translatorFor(language)("hq.help.none")} />
            ) : (
              <Articles
                key={rows.length}
                language={language}
                rows={rows}
                reload={read.reload}
                editHref={editHref}
              />
            )}
            {adding || article !== null ? (
              <ArticleDrawer
                key={article?.id ?? "new"}
                language={language}
                article={article}
                rows={rows}
                close={close}
                reload={read.reload}
              />
            ) : null}
          </>
        );
      }}
    </Answer>
  );
}
