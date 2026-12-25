"use client";

import type { Language, MatrixRow } from "@questify/shared";
import {
  Fragment,
  memo,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";
import { Found, NO_WORDS, Words } from "#src/components/console/TextBox.tsx";
import { PartHead, PartMenu, headId } from "#src/components/console/TextParts.tsx";
import styles from "#src/components/console/texts.module.css";
import { isByKey } from "#src/lib/console-texts.ts";
import { barOf, inUse, isChanged, readNow } from "#src/lib/console-translations.ts";
import { directionOf, otherLanguage, translatorFor } from "#src/lib/language.ts";
import type { Part } from "#src/lib/text-screens.ts";
import { Button } from "#src/ui/Button.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { useMenu } from "#src/ui/Menu.tsx";

type Speaks = Readonly<{ language: Language }>;

/** The id of a text's row, for the focus. */
export const rowId = (key: string): string => `text-${key}`;

/** A name of the code breaks only after a dot, never inside a word. */
const afterDots = (name: string): ReactNode =>
  name.split(".").map((part, at) => (
    <Fragment key={at}>
      {at === 0 ? null : (
        <>
          .<wbr />
        </>
      )}
      {part}
    </Fragment>
  ));

/** What a text is called in the code, and how it stands. With `quiet` the name waits until its row has the focus. */
export function TextName({
  language,
  row,
  words = NO_WORDS,
  quiet = false,
}: Speaks & Readonly<{ row: MatrixRow; words?: readonly string[]; quiet?: boolean }>) {
  const t = translatorFor(language);
  return (
    <div className={styles.name} data-quiet={quiet ? "" : undefined}>
      <code dir="ltr">
        <Found text={row.key} words={words} draw={afterDots} />
      </code>
      {inUse(row, "ar") || inUse(row, "en") ? (
        <Badge tone="info">{t("console.translations.changed")}</Badge>
      ) : null}
      {row.stale.ar || row.stale.en ? (
        <Badge tone="warning">{t("console.translations.stale")}</Badge>
      ) : null}
    </div>
  );
}

/**
 * One language of a text as people read it. Under a changed one stands the original, under one whose change nobody reads
 * that change. It runs as its own language does; what the second line is, is said in the page's.
 */
function Cell({
  language,
  row,
  code,
  words,
}: Speaks & Readonly<{ row: MatrixRow; code: Language; words: readonly string[] }>) {
  const used = inUse(row, code);
  const beside = used ? row.shipped[code] : row.stored[code];
  return (
    <div className={styles.cell} lang={code} dir={directionOf(code)}>
      <p>
        <Words text={readNow(row, code)} words={words} />
      </p>
      {beside === null ? null : (
        <p className={styles.beside}>
          <bdi lang={language} className={styles.what}>
            {translatorFor(language)(used ? "hq.translations.original" : "hq.translations.unused")}
          </bdi>{" "}
          <span>
            <Words text={beside} words={words} />
          </span>
        </p>
      )}
    </div>
  );
}

/**
 * What can be done with a text from its row: change it. Where nobody would read a change a lock stands instead and says
 * why and what the text is called, and one that was made all the same can be taken away.
 */
function RowAction({
  language,
  row,
  busy,
  edit,
  back,
}: Speaks &
  Readonly<{
    row: MatrixRow;
    busy: boolean;
    edit: (key: string) => void;
    back: (row: MatrixRow) => void;
  }>) {
  const t = translatorFor(language);
  const bar = barOf(row.key);
  if (bar === null) {
    return (
      <button
        type="button"
        className={styles.edit}
        aria-label={t("console.translations.edit", { key: row.key })}
        onClick={() => edit(row.key)}
      >
        <Icon name="edit" />
      </button>
    );
  }
  const says = `${t(`console.translations.${bar}`)} · ${row.key}`;
  return (
    <>
      <span className={styles.lock} role="img" aria-label={says} title={says}>
        <Icon name="lock" />
      </span>
      {isChanged(row) && !row.locked ? (
        <Button size="sm" className={styles.takeBack} disabled={busy} onClick={() => back(row)}>
          {t("hq.translations.useOriginal")}
        </Button>
      ) : null}
    </>
  );
}

type RowProps = Speaks &
  Readonly<{
    row: MatrixRow;
    /** What is searched for: it stands out in the text, and in its key when only that has it. */
    words: readonly string[];
    busy: boolean;
    edit: (key: string) => void;
    back: (row: MatrixRow) => void;
  }>;

/** A text in both languages, the page's own first. The whole row opens it. */
const TextRow = memo(function TextRow({ language, row, words, ...does }: RowProps) {
  return (
    <li id={rowId(row.key)} className={styles.row}>
      <Cell language={language} row={row} code={language} words={words} />
      <Cell language={language} row={row} code={otherLanguage(language)} words={words} />
      <TextName language={language} row={row} words={words} quiet={!isByKey(row, words)} />
      <RowAction language={language} row={row} {...does} />
    </li>
  );
});

/** How many rows more are drawn when the end of the drawn ones comes near. */
const STEP = 60;

/**
 * How many rows of a screen are drawn: thousands at once would hold up every press. Those of the `first` screens are there
 * at once, the others before anybody has scrolled to them. `rest` is what keeps the room of the ones that are not.
 */
function useDrawn(
  total: number,
  first: boolean,
): readonly [shown: number, rest: RefObject<HTMLLIElement | null>] {
  const [count, setCount] = useState(0);
  const shown = Math.min(total, first ? Math.max(count, STEP) : count);
  const rest = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (rest.current === null) {
      return undefined;
    }
    const near = new IntersectionObserver(
      (seen) => {
        if (seen.some(({ isIntersecting }) => isIntersecting)) {
          setCount(shown + STEP);
        }
      },
      { rootMargin: "1600px 0px" },
    );
    near.observe(rest.current);
    return () => near.disconnect();
  }, [shown, total]);
  return [shown, rest];
}

type ListProps = Omit<RowProps, "row"> &
  Readonly<{
    open: string | null;
    /** What stands in the place of the row that is open. */
    editor: (row: MatrixRow) => ReactNode;
  }>;

/** The texts of one screen under its name. */
function TextPart({
  part,
  first,
  menu,
  ask,
  open,
  editor,
  ...does
}: ListProps & Readonly<{ first: boolean }> & Omit<ComponentProps<typeof PartHead>, "language">) {
  const [shown, rest] = useDrawn(part.rows.length, first);
  const left = part.rows.length - shown;
  return (
    <div className={styles.part}>
      <PartHead language={does.language} part={part} menu={menu} ask={ask} />
      <ul aria-labelledby={headId(part.id)}>
        {part.rows.slice(0, shown).map((row) =>
          row.key === open ? (
            <li key={row.key} id={rowId(row.key)} className={styles.open}>
              {editor(row)}
            </li>
          ) : (
            <TextRow key={row.key} row={row} {...does} />
          ),
        )}
        {left === 0 ? null : (
          <li
            ref={rest}
            aria-hidden="true"
            className={styles.rest}
            style={{ "--rows": left } as CSSProperties}
          />
        )}
      </ul>
    </div>
  );
}

/** The screens, and whether the texts of each begin among the first ones of the list. */
function placed(parts: readonly Part[]): readonly Readonly<{ part: Part; first: boolean }>[] {
  let before = 0;
  return parts.map((part) => {
    const first = before < STEP;
    before += part.rows.length;
    return { part, first };
  });
}

/** The texts of one place, by screen. The name of each opens the list of all of them. */
export function TextRows({ parts, ...does }: ListProps & Readonly<{ parts: readonly Part[] }>) {
  const { menu } = useMenu();
  const [asked, setAsked] = useState<string | null>(null);
  const ask = (id: string, button: HTMLButtonElement) => {
    menu.button.current = button;
    setAsked(id);
  };
  return (
    <div className={styles.rows}>
      {placed(parts).map(({ part, first }) => (
        <TextPart
          key={part.id}
          part={part}
          first={first}
          menu={parts.length > 1 ? menu.id : undefined}
          ask={ask}
          {...does}
        />
      ))}
      <PartMenu language={does.language} parts={parts} menu={menu} at={asked} />
    </div>
  );
}
