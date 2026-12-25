"use client";

import {
  formatNumber,
  placeholdersOf,
  type Language,
  type MatrixRow,
  type MessageKey,
} from "@questify/shared";
import {
  Fragment,
  useId,
  useRef,
  type ChangeEvent,
  type CompositionEvent,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import styles from "#src/components/console/texts.module.css";
import { TEXT_LIMIT, inUse } from "#src/lib/console-translations.ts";
import { foundIn } from "#src/lib/find-text.ts";
import { directionOf, translatorFor } from "#src/lib/language.ts";
import { keepWhole, missingFrom, piecesOf, putBack, type Kept } from "#src/lib/placeholder-text.ts";
import { exampleOf } from "#src/lib/text-example.ts";
import { Button } from "#src/ui/Button.tsx";
import { ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import { Field, Textarea } from "#src/ui/Field.tsx";
import { Icon } from "#src/ui/Icon.tsx";

type Speaks = Readonly<{ language: Language }>;

/** What a search looks for while nothing is typed. */
export const NO_WORDS: readonly string[] = [];

/**
 * A text in which the words of a search stand out. The letters stay as wide as they were, so the Arabic ones still join.
 * `draw` is how a piece of it is drawn, when it is more than its letters.
 */
export function Found({
  text,
  words,
  draw = (piece) => piece,
}: Readonly<{
  text: string;
  words: readonly string[];
  draw?: (piece: string) => ReactNode;
}>) {
  const spans = words.length === 0 ? [] : foundIn(text, words);
  const ends = [0, ...spans.map(([, to]) => to)];
  return (
    <>
      {spans.map(([from, to], at) => (
        <Fragment key={from}>
          {draw(text.slice(ends[at], from))}
          <mark className={styles.found}>{draw(text.slice(from, to))}</mark>
        </Fragment>
      ))}
      {draw(text.slice(ends.at(-1)))}
    </>
  );
}

/**
 * A text with each place that is filled in later ({points}) drawn as one piece. Such a place runs from left to right in
 * itself; under a box (`typed`) it takes the direction the box gives it, so that the two lie on each other.
 */
export function Words({
  text,
  typed = false,
  words = NO_WORDS,
}: Readonly<{ text: string; typed?: boolean; words?: readonly string[] }>) {
  return piecesOf(text).map(({ text: piece, at, placeholder }) =>
    !placeholder ? (
      <Found key={at} text={piece} words={words} />
    ) : typed ? (
      <span key={at} className={styles.place}>
        {piece}
      </span>
    ) : (
      <bdi key={at} dir="ltr" className={styles.place}>
        <Found text={piece} words={words} />
      </bdi>
    ),
  );
}

/** A wording under the name of what it is: the name speaks the page's language, the wording runs as its own does. */
function Named({
  language,
  what,
  code,
  children,
}: Speaks & Readonly<{ what: MessageKey; code: Language; children: ReactNode }>) {
  return (
    <div className={styles.named}>
      <dt>{translatorFor(language)(what)}</dt>
      <dd lang={code} dir={directionOf(code)}>
        {children}
      </dd>
    </div>
  );
}

/** What there is of a text in one language: the original, the one in use, and one that is saved and not in use. */
function keptOf(
  row: MatrixRow,
  code: Language,
): readonly Readonly<{ what: MessageKey; text: string }>[] {
  const [shipped, stored] = [row.shipped[code], row.stored[code]];
  if (stored === null) {
    return [{ what: "hq.translations.originalInUse", text: shipped }];
  }
  return inUse(row, code)
    ? [
        { what: "hq.translations.original", text: shipped },
        { what: "hq.translations.inUse", text: stored },
      ]
    : [
        { what: "hq.translations.originalInUse", text: shipped },
        { what: "hq.translations.unused", text: stored },
      ];
}

/** The wordings there are, over the box. One that is about to go with the next Save (`cleared`) is not among them. */
function Kept({
  language,
  id,
  code,
  row,
  cleared,
}: Speaks & Readonly<{ id: string; code: Language; row: MatrixRow; cleared: boolean }>) {
  return (
    <dl id={id} className={styles.kept}>
      {keptOf(row, code)
        .filter(({ what }) => !cleared || what !== "hq.translations.unused")
        .map(({ what, text }) => (
          <Named key={what} language={language} what={what} code={code}>
            <Words text={text} />
          </Named>
        ))}
    </dl>
  );
}

/** One line of a text: a key that would start another one does nothing. */
const noNewLine = (pressed: KeyboardEvent): void => {
  if (pressed.key === "Enter") {
    pressed.preventDefault();
  }
};

/**
 * What typing does in a box. A place that is filled in later is one piece in it: it goes whole or it stays, nothing can
 * be typed into it, and one that went can be put back at the caret.
 */
function useTyping(
  box: RefObject<HTMLTextAreaElement | null>,
  {
    value,
    names,
    change,
  }: Readonly<{ value: string; names: readonly string[] }> &
    Readonly<{ change: (value: string) => void }>,
) {
  /**
   * What the box held before a word that is still being put together, as a phone's keyboard does with every word. Touched
   * in between, its letters would come twice, so it is corrected at its end.
   */
  const composed = useRef<string | null>(null);
  /**
   * The box holds the corrected text, with the caret where the correction ends, before the next letter comes: one that is
   * typed before the page is drawn again would else land elsewhere.
   */
  const put = ({ text, caret }: Kept) => {
    const field = box.current;
    if (field !== null) {
      field.value = text;
      field.focus();
      field.setSelectionRange(caret, caret);
    }
    change(text);
  };
  const correct = (before: string, field: HTMLTextAreaElement) => {
    const kept = keepWhole(before, field.value, field.selectionEnd, names);
    if (kept.text === field.value) {
      change(kept.text);
    } else {
      put(kept);
    }
  };
  return {
    type: ({ target }: ChangeEvent<HTMLTextAreaElement>) => {
      if (composed.current === null) {
        correct(value, target);
      } else {
        change(target.value);
      }
    },
    compose: () => {
      composed.current = value;
    },
    composed: ({ currentTarget }: CompositionEvent<HTMLTextAreaElement>) => {
      const before = composed.current ?? value;
      composed.current = null;
      correct(before, currentTarget);
    },
    back: (name: string) => {
      const end = value.length;
      const { selectionStart = end, selectionEnd = end } = box.current ?? {};
      put(putBack(value, { start: selectionStart, end: selectionEnd }, name, names));
    },
  };
}

/** Why a text cannot be saved. What is typed here can only lack a place or be longer than the server takes. */
const faultOf = (language: Language, code: Language, missing: readonly string[]): string => {
  const t = translatorFor(language);
  return missing.length > 0
    ? t("hq.translations.missing")
    : t(`hq.both.wrong.${code}`, { max: formatNumber(TEXT_LIMIT, language) });
};

/** Under the box: the places to put back, the line as a player reads it, and the way to the original. */
function Under({
  language,
  code,
  row,
  text,
  missing,
  busy,
  back,
  original,
}: Speaks &
  Readonly<{
    code: Language;
    row: MatrixRow;
    /** What the box holds; empty stands for the original. */
    text: string;
    missing: readonly string[];
    busy: boolean;
    back: (name: string) => void;
    original: (() => void) | undefined;
  }>) {
  const t = translatorFor(language);
  const read = text.trim() === "" ? row.shipped[code] : text;
  return (
    <>
      {missing.length === 0 ? null : (
        <div className={styles.under}>
          {missing.map((name) => (
            <Button key={name} size="sm" disabled={busy} onClick={() => back(name)}>
              <Icon name="plus" />
              {t("hq.translations.putBack", { place: `{${name}}` })}
            </Button>
          ))}
        </div>
      )}
      {placeholdersOf(read).length === 0 ? null : (
        <dl className={styles.kept}>
          <Named language={language} what="hq.translations.example" code={code}>
            {exampleOf(row.key, read, code)}
          </Named>
        </dl>
      )}
      {original === undefined ? null : (
        <div className={styles.under}>
          <Button size="sm" disabled={busy} onClick={original}>
            {t("hq.translations.useOriginal")}
          </Button>
        </div>
      )}
    </>
  );
}

/**
 * One language of a text while it is changed: what there is of it, the box for the new one, and how a player reads that.
 * An empty box stands for the original, and so does `value` as null: then what was saved goes with the next Save.
 */
export function TextBox({
  language,
  code,
  row,
  value,
  wrong,
  busy,
  change,
}: Speaks &
  Readonly<{
    /** The language of the text itself. */
    code: Language;
    row: MatrixRow;
    value: string | null;
    /** It cannot be saved like this. */
    wrong: boolean;
    busy: boolean;
    change: (value: string | null) => void;
  }>) {
  const t = translatorFor(language);
  const id = useId();
  const box = useRef<HTMLTextAreaElement>(null);
  const shipped = row.shipped[code];
  const text = value ?? shipped;
  const typing = useTyping(box, { value: text, names: placeholdersOf(shipped), change });
  const missing = text.trim() === "" ? [] : missingFrom(shipped, text);
  const named = t(`texts.language.${code}`);
  const own = { lang: code, dir: directionOf(code) };
  return (
    <div role="group" aria-labelledby={`${id}-language`} className={styles.side}>
      <p id={`${id}-language`} className={styles.language}>
        {named}
      </p>
      <Kept language={language} id={`${id}-kept`} code={code} row={row} cleared={value === null} />
      <div className={styles.entry}>
        <Field
          id={id}
          label={
            <>
              {t("hq.translations.new")}
              <ScreenReaderOnly> · {named}</ScreenReaderOnly>
            </>
          }
          error={wrong ? faultOf(language, code, missing) : undefined}
        >
          <div className={styles.box}>
            <div className={styles.mirror} aria-hidden="true" {...own}>
              <Words typed text={text === "" ? shipped : text} />
            </div>
            <Textarea
              ref={box}
              rows={1}
              maxLength={TEXT_LIMIT}
              placeholder={shipped}
              value={text}
              readOnly={busy}
              aria-describedby={wrong ? `${id}-kept ${id}-error` : `${id}-kept`}
              onKeyDown={noNewLine}
              onChange={typing.type}
              onCompositionStart={typing.compose}
              onCompositionEnd={typing.composed}
              {...own}
            />
          </div>
        </Field>
        <span className={styles.length}>{t("hq.translations.length", { count: text.length })}</span>
      </div>
      <Under
        language={language}
        code={code}
        row={row}
        text={text}
        missing={missing}
        busy={busy}
        back={typing.back}
        original={
          row.stored[code] === null || value === null
            ? undefined
            : () => {
                change(null);
                box.current?.focus();
              }
        }
      />
    </div>
  );
}
