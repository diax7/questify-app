"use client";

import type { Language } from "@questify/shared";
import {
  useEffect,
  useId,
  useRef,
  type FocusEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { PairRow } from "#src/components/organizer/PairRow.tsx";
import styles from "#src/components/quests/form.module.css";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { changed, withWords, type Item } from "#src/lib/quest-config.ts";
import { onlyIn, type Texts } from "#src/lib/two-languages.ts";
import { Button } from "#src/ui/Button.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { IconButton } from "#src/ui/IconControl.tsx";

const LIMIT = 120;

const textsOf = ({ text: { ar = "", en = "" } }: Item): Texts => ({ ar, en });

/** The right one of the answers, and the press that makes another one right. */
type Right = Readonly<{ id: string; choose: (id: string) => void }>;

/** What the rows need of the form they stand in: its language, whether it waits, and when a row may say it is wrong. */
type RowsForm<Name extends string> = Readonly<{
  place: Readonly<{ language: Language }>;
  busy: boolean;
  form: Readonly<{
    problem: (field: Name, empty?: boolean) => string | undefined;
    checked: Readonly<{ leave: (field: Name) => (blur: FocusEvent) => void }>;
  }>;
}>;

type Rows<One extends Item, Name extends string> = Readonly<{
  part: RowsForm<Name>;
  /** What the list is, for a screen reader: "Options". */
  label: string;
  /** What one of it is called: "Option 2". */
  nameOf: (number: number) => string;
  /** The field of the form a row's problem belongs to. */
  fieldOf: (id: string) => Name;
  items: readonly One[];
  least: number;
  most: number;
  addLabel: string;
  removeLabel: (number: number) => string;
  /** The most characters of one in a language. */
  limit?: number;
  make: () => One;
  /** For answers of which one is right. */
  right?: Right;
  change: (items: readonly One[]) => void;
}>;

/** Puts the focus into a row once it is drawn: into a new one, or the one beside a row that went. */
function useRowFocus(box: RefObject<HTMLElement | null>) {
  const next = useRef<string | null>(null);
  const into = (id: string, language?: Language) => {
    const which = language === undefined ? "input[lang]" : `input[lang="${language}"]`;
    box.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(id)}"] ${which}`)?.focus();
  };
  useEffect(() => {
    if (next.current !== null) {
      into(next.current);
      next.current = null;
    }
  });
  return {
    /** Now. */
    into,
    /** After the next drawing. */
    follow: (id: string | undefined) => {
      next.current = id ?? null;
    },
  };
}

/** The round button before one of the answers: whether it is the right one. */
function RightOne({
  language,
  group,
  id,
  right,
  busy,
}: Readonly<{ language: Language; group: string; id: string; right: Right; busy: boolean }>) {
  const says = useTranslator(language)("quests.quiz.right");
  return (
    <input
      type="radio"
      name={group}
      className={styles.right}
      aria-label={says}
      title={says}
      checked={right.id === id}
      disabled={busy}
      onChange={() => right.choose(id)}
    />
  );
}

/** One of the list: its words in both languages, whether it is the right one, and the way to take it out. */
function WordRow<One extends Item, Name extends string>({
  rows,
  item,
  at,
  group,
  enter,
  remove,
}: Readonly<{
  rows: Rows<One, Name>;
  item: One;
  at: number;
  /** Names the round buttons of one question. */
  group: string;
  /** Enter goes on to the next row instead of sending the form. */
  enter: (language: Language) => void;
  remove: () => void;
}>) {
  const { part, nameOf, fieldOf, items, least, removeLabel, limit = LIMIT, right, change } = rows;
  const { place, form, busy } = part;
  const { language } = place;
  const t = useTranslator(language);
  const id = useId();
  const field = fieldOf(item.id);
  const texts = textsOf(item);
  const blank = onlyIn(texts) === "none";
  const error = form.problem(field, blank);
  const pressed = (lang: Language) => (event: KeyboardEvent) => {
    if (event.key === "Enter" && !event.nativeEvent.isComposing) {
      event.preventDefault();
      enter(lang);
    }
  };
  return (
    <div role="group" aria-label={nameOf(at + 1)} data-row={item.id} className={styles.wordRow}>
      {right === undefined ? null : (
        <RightOne language={language} group={group} id={item.id} right={right} busy={busy} />
      )}
      <PairRow
        language={language}
        className={styles.words}
        nameOf={(lang) => t(`layout.language.${lang}`)}
        texts={texts}
        neither={error === undefined ? undefined : id}
        limit={limit}
        disabled={busy}
        leave={form.checked.leave(field)}
        press={pressed}
        change={(lang, text) =>
          change(
            changed<Item>(items, item.id, {
              text: withWords(item.text, lang, text),
            }) as readonly One[],
          )
        }
      />
      <IconButton
        icon="close"
        label={removeLabel(at + 1)}
        disabled={busy || items.length <= least}
        onClick={remove}
      />
      {error === undefined ? null : (
        <p id={id} role="alert" className={styles.rowError}>
          {blank ? t("studio.pair.neither") : error}
        </p>
      )}
    </div>
  );
}

/** Over the rows, which side is which language; a narrow form says it in the empty boxes instead. */
function Heads({ language, right }: Readonly<{ language: Language; right: boolean }>) {
  const t = useTranslator(language);
  const other = language === "ar" ? "en" : "ar";
  return (
    <div aria-hidden="true" className={styles.wordHeads}>
      {right ? <Icon name="check" /> : null}
      <div className={styles.words}>
        <span>{t(`layout.language.${language}`)}</span>
        <span>{t(`layout.language.${other}`)}</span>
      </div>
      <span />
    </div>
  );
}

/**
 * A short list somebody writes in both languages, a line for each: the options of a vote, the answers of a question, the
 * steps of a stamp card. Enter goes to the next line, and makes one after the last.
 */
export function WordRows<One extends Item, Name extends string>(rows: Rows<One, Name>) {
  const { part, label, items, most, addLabel, right, make, change } = rows;
  const group = useId();
  const box = useRef<HTMLDivElement>(null);
  const { into, follow } = useRowFocus(box);
  const full = items.length >= most;
  const add = () => {
    const made = make();
    follow(made.id);
    change([...items, made]);
  };
  const enter = (at: number) => (language: Language) => {
    const next = items[at + 1];
    if (next !== undefined) {
      into(next.id, language);
    } else if (!full) {
      add();
    }
  };
  const remove = (at: number) => () => {
    follow((items[at + 1] ?? items[at - 1])?.id);
    change(items.filter((_, index) => index !== at));
  };
  return (
    <div
      ref={box}
      role="group"
      aria-label={label}
      className={styles.wordRows}
      data-right={right === undefined ? undefined : ""}
    >
      <Heads language={part.place.language} right={right !== undefined} />
      {items.map((item, at) => (
        <WordRow
          key={item.id}
          rows={rows}
          item={item}
          at={at}
          group={group}
          enter={enter(at)}
          remove={remove(at)}
        />
      ))}
      {full ? null : (
        <div>
          <Button size="sm" disabled={part.busy} onClick={add}>
            <Icon name="plus" />
            {addLabel}
          </Button>
        </div>
      )}
    </div>
  );
}
