"use client";

import {
  WORDS_PAGE,
  WORD_LANGUAGES,
  WORD_MATCHES,
  formatNumber,
  type AllowWord,
  type Language,
  type ListWord,
  type RetiredName,
  type WordLanguage,
  type WordMatch,
} from "@questify/shared";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { ActionDialog } from "#src/components/console/ActionDialog.tsx";
import styles from "#src/components/console/console.module.css";
import { Finder } from "#src/components/console/Finder.tsx";
import { GrowingRows } from "#src/components/console/GrowingRows.tsx";
import { Choices, Only } from "#src/components/console/Only.tsx";
import { NothingFound } from "#src/components/console/Parts.tsx";
import { useRefused } from "#src/components/console/use-refused.ts";
import { useRowsFocus } from "#src/components/console/use-rows-focus.ts";
import { Segments } from "#src/components/event/Choices.tsx";
import { actionId } from "#src/components/inbox/use-answered.ts";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { dayOf } from "#src/lib/console-organizers.ts";
import {
  ALLOW_API,
  RELEASE_API,
  WORDS_API,
  allowPath,
  allowWordPath,
  readAllowWords,
  readRetired,
  readWords,
  retiredPath,
  wordPath,
  wordsPath,
} from "#src/lib/console-words.ts";
import { isolate, translatorFor } from "#src/lib/language.ts";
import { errorCodeOf } from "#src/lib/sign-in-errors.ts";
import { useConsolePages, type GrowingList, type RowsPage } from "#src/lib/use-console-pages.ts";
import { Button } from "#src/ui/Button.tsx";
import { Field, Input } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { IconButton } from "#src/ui/IconControl.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { ListRow } from "#src/ui/ListRow.tsx";
import { ListToolbar, useListFilter } from "#src/ui/ListToolbar.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";
import { useToast } from "#src/ui/Toast.tsx";

type Speaks = Readonly<{ language: Language }>;

/** The words of a page, and where the next ones start; a page that is not full is the last one. */
function pageOf<Word>(
  words: readonly Word[],
  nameOf: (word: Word) => string,
  total?: number,
): RowsPage<Word, string, number> {
  const last = words.at(-1);
  return {
    rows: words,
    next: words.length < WORDS_PAGE || last === undefined ? null : nameOf(last),
    ...(total === undefined ? {} : { extra: total }),
  };
}

function readBlocked(body: unknown): RowsPage<ListWord, string, number> | undefined {
  const page = readWords(body);
  return page === undefined ? undefined : pageOf(page.words, ({ word }) => word, page.total);
}

function readAllowed(body: unknown): RowsPage<AllowWord, string, number> | undefined {
  const page = readAllowWords(body);
  return page === undefined ? undefined : pageOf(page.words, ({ word }) => word, page.total);
}

function readNames(body: unknown): RowsPage<RetiredName, string, number> | undefined {
  const names = readRetired(body);
  return names === undefined ? undefined : pageOf(names, ({ fold }) => fold);
}

/** What a word of a list says, what it is asked before it goes, and what is said after. */
type Leaving = Readonly<{ question: string; body: string; action: string; says: string }>;

/** A list of words, each with one way out of it. The one after a word that left takes the focus. */
function WordRows<Word>({
  language,
  list,
  nameOf,
  row,
  leaving,
  leave,
  empty,
}: Speaks &
  Readonly<{
    list: GrowingList<Word, number>;
    nameOf: (word: Word) => string;
    row: (word: Word, go: Readonly<{ id: string; press: () => void }>) => ReactNode;
    leaving: (word: Word) => Leaving;
    leave: (word: Word) => Readonly<{ method: "POST" | "DELETE"; path: string; payload?: object }>;
    empty: ReactNode;
  }>) {
  const { say } = useToast();
  const { state, reload } = list;
  const { send } = useChange(language, "", (body) => {
    // A colleague took it off the list first: the list shows that.
    if (errorCodeOf(body) === "not_found") {
      void reload();
    }
    return undefined;
  });
  const { ask, dialog } = useConfirmation(language);
  const names = useMemo(
    () => (state.kind === "ready" ? state.value.map((word) => nameOf(word)) : []),
    [state, nameOf],
  );
  useRowsFocus(names);
  const press = (word: Word) => {
    const { question, body, action, says } = leaving(word);
    ask({
      title: question,
      body,
      confirmLabel: action,
      run: async () => {
        if ((await send(leave(word))) !== null) {
          say(says);
          await reload();
        }
      },
    });
  };
  return (
    <>
      <GrowingRows
        language={language}
        list={list}
        empty={empty}
        row={(word) => row(word, { id: actionId(nameOf(word)), press: () => press(word) })}
      />
      {dialog}
    </>
  );
}

const wordOf = ({ word }: Readonly<{ word: string }>): string => word;
const foldOf = ({ fold }: RetiredName): string => fold;

/** A word on one line, with a quiet bin at its end. */
function WordRow({
  language,
  word,
  facts,
  go,
}: Speaks &
  Readonly<{
    word: string;
    facts: readonly string[];
    go: Readonly<{ id: string; press: () => void }>;
  }>) {
  const t = translatorFor(language);
  return (
    <ListRow
      language={language}
      title={word}
      facts={facts}
      tight
      action={
        <IconButton
          id={go.id}
          icon="trash"
          label={t("liveOps.rowAction", { action: t("console.wordLists.remove"), name: word })}
          onClick={go.press}
        />
      }
    />
  );
}

/** What was searched for: the words typed, and for the list words their language and how they match. */
type Asked = Readonly<{ q: string; language: WordLanguage | null; match: WordMatch | null }>;
const EVERYTHING: Asked = { q: "", language: null, match: null };

function BlockedWords({
  language,
  asked,
  clear,
}: Speaks & Readonly<{ asked: Asked; clear: () => void }>) {
  const t = translatorFor(language);
  const list = useConsolePages<ListWord, string, number>(
    (after) =>
      wordsPath({ q: asked.q, language: asked.language ?? "", match: asked.match ?? "" }, after),
    readBlocked,
  );
  return (
    <WordRows
      language={language}
      list={list}
      nameOf={wordOf}
      leaving={({ word }) => ({
        question: t("console.wordLists.removeConfirm", { word: isolate(word) }),
        body: t("hq.words.removed.body"),
        action: t("console.wordLists.remove"),
        says: t("console.wordLists.removed"),
      })}
      leave={({ word }) => ({ method: "DELETE", path: wordPath(word) })}
      empty={<NothingFound language={language} searched={asked.q !== ""} clear={clear} />}
      row={(word, go) => (
        <WordRow
          key={word.word}
          language={language}
          word={word.word}
          facts={[
            t(`console.wordLists.language.${word.language}`),
            t(`console.wordLists.match.${word.match}`),
          ]}
          go={go}
        />
      )}
    />
  );
}

/** The names Questify took from players (ADR-420): nobody can take one until it is released here. */
function RetiredNames({
  language,
  asked,
  clear,
}: Speaks & Readonly<{ asked: Asked; clear: () => void }>) {
  const t = translatorFor(language);
  const list = useConsolePages<RetiredName, string, number>(
    (after) => retiredPath(asked.q, after),
    readNames,
  );
  return (
    <WordRows
      language={language}
      list={list}
      nameOf={foldOf}
      leaving={({ fold }) => ({
        question: t("hq.words.release.title", { name: isolate(`@${fold}`) }),
        body: t("hq.words.release.body"),
        action: t("console.wordLists.retired.release"),
        says: t("console.wordLists.retired.released"),
      })}
      leave={({ fold }) => ({ method: "POST", path: RELEASE_API, payload: { username: fold } })}
      empty={
        asked.q === "" ? (
          <StateView art="guide-sleep" title={t("console.wordLists.retired.empty")} />
        ) : (
          <NothingFound language={language} clear={clear} />
        )
      }
      row={(name, go) => (
        <ListRow
          key={name.fold}
          language={language}
          title={`@${name.fold}`}
          facts={[t("hq.words.retiredOn", { date: dayOf(name.retiredAt, language) })]}
          action={
            <Button
              id={go.id}
              aria-label={t("liveOps.rowAction", {
                action: t("console.wordLists.retired.release"),
                name: `@${name.fold}`,
              })}
              onClick={go.press}
            >
              {t("console.wordLists.retired.release")}
            </Button>
          }
        />
      )}
    />
  );
}

const WORD_REFUSED = [
  "word_exists",
  "invalid_word",
  "invalid_allow_word",
  "allow_word_listed",
  "allow_word_unsafe",
];

/** A new word for a list. The API folds it, and refuses what cannot be on that list. */
function AddDialog({
  language,
  allowed,
  close,
  done,
}: Speaks &
  Readonly<{
    /** For the words that names may hold, not for the ones they may not. */
    allowed: boolean;
    close: () => void;
    done: (word: string) => void;
  }>) {
  const t = translatorFor(language);
  const field = useRef<HTMLInputElement>(null);
  const [word, setWord] = useState("");
  const [missing, setMissing] = useState(false);
  const [lang, setLang] = useState<WordLanguage>(language);
  const [match, setMatch] = useState<WordMatch>("word");
  const { refused, own, forget } = useRefused(language, WORD_REFUSED);
  const { busy, send } = useChange(language, "", own);
  const add = async (form: HTMLFormElement) => {
    const typed = word.trim();
    if (typed.length < 2) {
      setMissing(true);
      focusFirst(form);
      return;
    }
    const answer = await send(
      allowed
        ? { method: "POST", path: ALLOW_API, payload: { word: typed } }
        : { method: "POST", path: WORDS_API, payload: { word: typed, match, language: lang } },
    );
    if (answer === null) {
      field.current?.focus();
      return;
    }
    done(typed);
  };
  const action = t(allowed ? "console.nameAllow.add" : "console.wordLists.add");
  return (
    <ActionDialog
      language={language}
      title={action}
      action={action}
      busy={busy}
      first={field}
      cancel={close}
      send={(form) => void add(form)}
    >
      <Field
        label={t("console.wordLists.word")}
        info={allowed ? infoTip(t, "console.nameAllow.hint") : undefined}
        error={missing ? t("hq.words.short") : refused}
      >
        <Input
          ref={field}
          dir="auto"
          autoComplete="off"
          maxLength={60}
          value={word}
          readOnly={busy}
          onChange={(changed) => {
            setWord(changed.target.value);
            setMissing(false);
            forget();
          }}
        />
      </Field>
      {allowed ? null : (
        <>
          <Segments
            legend={t("console.wordLists.language")}
            options={WORD_LANGUAGES.map((value) => ({
              value,
              label: t(`console.wordLists.language.${value}`),
            }))}
            value={lang}
            disabled={busy}
            change={setLang}
          />
          <Segments
            legend={t("console.wordLists.match")}
            options={WORD_MATCHES.map((value) => ({
              value,
              label: t(`console.wordLists.match.${value}`),
            }))}
            value={match}
            disabled={busy}
            change={setMatch}
          />
        </>
      )}
    </ActionDialog>
  );
}

/** The button that adds a word, and what follows: it says so, and `added` reads the list again. */
function useAdding(language: Language, allowed: boolean, added: (word: string) => void) {
  const t = translatorFor(language);
  const { say } = useToast();
  const [adding, setAdding] = useState(false);
  return {
    button: (
      <Button variant="primary" onClick={() => setAdding(true)}>
        {t(allowed ? "console.nameAllow.add" : "console.wordLists.add")}
      </Button>
    ),
    dialog: adding ? (
      <AddDialog
        language={language}
        allowed={allowed}
        close={() => setAdding(false)}
        done={(word) => {
          setAdding(false);
          say(t(allowed ? "console.nameAllow.added" : "console.wordLists.added"));
          added(word);
        }}
      />
    ) : null,
  };
}

/** The language of the words shown. */
function LanguageFilter({
  language,
  value,
  choose,
}: Speaks &
  Readonly<{ value: WordLanguage | null; choose: (value: WordLanguage | null) => void }>) {
  const t = translatorFor(language);
  return (
    <Only
      label={t("console.wordLists.language")}
      all={t("hq.words.allLanguages")}
      options={WORD_LANGUAGES.map((code) => ({
        value: code,
        label: t(`console.wordLists.language.${code}`),
      }))}
      value={value}
      choose={choose}
    />
  );
}

/**
 * Words refused in usernames and marked in player text (T-705, FR-1779), and the usernames taken from players. They are
 * offensive, so none is on the page until somebody searches; Search with nothing typed brings them all. A change applies
 * at once and renames nobody.
 */
export function BlockedWordsPage({ language }: Speaks) {
  const t = translatorFor(language);
  const filter = useListFilter({ personal: true });
  const [asked, setAsked] = useState<Asked | null>(null);
  /** Counts the searches and the words added here: each reads the list anew, from its first page. */
  const [round, setRound] = useState(0);
  const { button, dialog } = useAdding(language, false, () => setRound(round + 1));
  const retired = filter.show === "retired";
  const { q, language: lang, match } = asked ?? EVERYTHING;
  const change = (part: Partial<Asked>) => setAsked({ q, language: lang, match, ...part });
  const shown = { language, asked: asked ?? EVERYTHING, clear: () => setAsked(null) };
  return (
    <Stack>
      <PageHeader
        title={t("console.wordLists.title")}
        info={infoTip(t, retired ? "console.wordLists.retired.intro" : "console.wordLists.intro")}
        primary={button}
      />
      <Finder
        language={language}
        label={t(retired ? "hq.words.findName" : "console.wordLists.word")}
        asked={q}
        second
        waits
        find={(text) => {
          change({ q: text });
          setRound(round + 1);
        }}
      />
      <div className={styles.filters}>
        <ListToolbar
          language={language}
          list={filter}
          total={0}
          filters={[
            { key: "all", label: t("console.wordLists.lists") },
            { key: "retired", label: t("console.wordLists.retired") },
          ]}
          action={
            retired ? undefined : (
              <Choices>
                <LanguageFilter
                  language={language}
                  value={lang}
                  choose={(chosen) => change({ language: chosen })}
                />
                <Only
                  label={t("console.wordLists.match")}
                  all={t("hq.words.allMatches")}
                  options={WORD_MATCHES.map((value) => ({
                    value,
                    label: t(`console.wordLists.match.${value}`),
                  }))}
                  value={match}
                  choose={(chosen) => change({ match: chosen })}
                />
              </Choices>
            )
          }
        />
      </div>
      {asked === null ? null : retired ? (
        <RetiredNames key={round} {...shown} />
      ) : (
        <BlockedWords key={round} {...shown} />
      )}
      {dialog}
    </Stack>
  );
}

/** Words of real names that the check of full names lets through (FR-1779, ADR-817). */
export function AllowedWordsPage({ language }: Speaks) {
  const t = translatorFor(language);
  const [asked, setAsked] = useState<Asked>(EVERYTHING);
  const list = useConsolePages<AllowWord, string, number>(
    (after) => allowPath({ q: asked.q, language: asked.language ?? "" }, after),
    readAllowed,
  );
  const { button, dialog } = useAdding(language, true, () => void list.reload());
  return (
    <Stack>
      <PageHeader
        title={t("console.nameAllow.title")}
        info={infoTip(t, "console.nameAllow.intro")}
        primary={button}
        meta={
          list.extra === undefined
            ? undefined
            : t("console.wordLists.total", { count: formatNumber(list.extra, language) })
        }
      />
      <Finder
        language={language}
        label={t("console.wordLists.word")}
        asked={asked.q}
        second
        list={list}
        find={(q) => setAsked({ ...asked, q })}
      />
      <Choices>
        <LanguageFilter
          language={language}
          value={asked.language}
          choose={(chosen) => setAsked({ ...asked, language: chosen })}
        />
      </Choices>
      <WordRows
        language={language}
        list={list}
        nameOf={wordOf}
        leaving={({ word }) => ({
          question: t("hq.words.stop.title", { word: isolate(word) }),
          body: t("hq.words.stop.body"),
          action: t("console.wordLists.remove"),
          says: t("console.nameAllow.removed"),
        })}
        leave={({ word }) => ({ method: "DELETE", path: allowWordPath(word) })}
        empty={
          asked === EVERYTHING ? (
            <StateView art="guide-sleep" title={t("console.nameAllow.empty")} />
          ) : (
            <NothingFound
              language={language}
              searched={asked.q !== ""}
              clear={() => setAsked(EVERYTHING)}
            />
          )
        }
        row={(word, go) => (
          <WordRow
            key={word.word}
            language={language}
            word={word.word}
            facts={[t(`console.wordLists.language.${word.language}`)]}
            go={go}
          />
        )}
      />
      {dialog}
    </Stack>
  );
}
