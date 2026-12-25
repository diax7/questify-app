"use client";

import type { Language, MatrixRow } from "@questify/shared";
import { Fragment, memo, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Words } from "#src/components/console/TextBox.tsx";
import styles from "#src/components/console/texts.module.css";
import { barOf, inUse, isChanged, readNow } from "#src/lib/console-translations.ts";
import { directionOf, otherLanguage, translatorFor } from "#src/lib/language.ts";
import { Button } from "#src/ui/Button.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { Icon } from "#src/ui/Icon.tsx";

type Speaks = Readonly<{ language: Language }>;

/** The id of a text's row, for the focus. */
export const rowId = (key: string): string => `text-${key}`;

/**
 * What a text is called in the code, and how it stands. Such a name breaks only after a dot, never inside a word.
 */
export function TextName({ language, row }: Speaks & Readonly<{ row: MatrixRow }>) {
  const t = translatorFor(language);
  return (
    <div className={styles.name}>
      <code dir="ltr">
        {row.key.split(".").map((part, at) => (
          <Fragment key={at}>
            {at === 0 ? null : (
              <>
                .<wbr />
              </>
            )}
            {part}
          </Fragment>
        ))}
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
function Cell({ language, row, code }: Speaks & Readonly<{ row: MatrixRow; code: Language }>) {
  const used = inUse(row, code);
  const beside = used ? row.shipped[code] : row.stored[code];
  return (
    <div className={styles.cell} lang={code} dir={directionOf(code)}>
      <p>
        <Words text={readNow(row, code)} />
      </p>
      {beside === null ? null : (
        <p className={styles.beside}>
          <bdi lang={language} className={styles.what}>
            {translatorFor(language)(used ? "hq.translations.original" : "hq.translations.unused")}
          </bdi>{" "}
          <span>
            <Words text={beside} />
          </span>
        </p>
      )}
    </div>
  );
}

/**
 * What can be done with a text from its row: change it. Where nobody would read a change a lock stands instead and says
 * why, and one that was made all the same can be taken away.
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
  const says = t(`console.translations.${bar}`);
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
    busy: boolean;
    edit: (key: string) => void;
    back: (row: MatrixRow) => void;
  }>;

/** A text in both languages, the page's own first. The whole row opens it. */
const TextRow = memo(function TextRow({ language, row, ...does }: RowProps) {
  return (
    <li id={rowId(row.key)} className={styles.row}>
      <Cell language={language} row={row} code={language} />
      <Cell language={language} row={row} code={otherLanguage(language)} />
      <TextName language={language} row={row} />
      <RowAction language={language} row={row} {...does} />
    </li>
  );
});

/** How many rows more are drawn when the end of the drawn ones comes near. */
const STEP = 60;

/**
 * How many rows are drawn: thousands at once would hold up every press. The next ones are there before anybody has
 * scrolled to them. Another list (`name`) starts over.
 */
function useDrawn(
  total: number,
  name: string,
): readonly [number, RefObject<HTMLDivElement | null>] {
  const [drawn, setDrawn] = useState({ name, count: STEP });
  if (drawn.name !== name) {
    setDrawn({ name, count: STEP });
  }
  const end = useRef<HTMLDivElement>(null);
  const shown = Math.min(total, drawn.count);
  useEffect(() => {
    if (end.current === null || shown === total) {
      return undefined;
    }
    const near = new IntersectionObserver(
      (seen) => {
        if (seen.some(({ isIntersecting }) => isIntersecting)) {
          setDrawn((now) => ({ ...now, count: now.count + STEP }));
        }
      },
      { rootMargin: "1600px 0px" },
    );
    near.observe(end.current);
    return () => near.disconnect();
  }, [shown, total]);
  return [shown, end];
}

/** The texts of one place, as many as are needed. `editor` stands in the place of the row that is open. */
export function TextRows({
  language,
  rows,
  name,
  open,
  editor,
  ...does
}: Omit<RowProps, "row"> &
  Readonly<{
    rows: readonly MatrixRow[];
    /** What narrows the list, in one word: another one is another list. */
    name: string;
    open: string | null;
    editor: (row: MatrixRow) => ReactNode;
  }>) {
  const t = translatorFor(language);
  const [shown, end] = useDrawn(rows.length, name);
  return (
    <div className={styles.rows}>
      <ul aria-label={t("console.translations.title")}>
        {rows.slice(0, shown).map((row) =>
          row.key === open ? (
            <li key={row.key} id={rowId(row.key)} className={styles.open}>
              {editor(row)}
            </li>
          ) : (
            <TextRow key={row.key} language={language} row={row} {...does} />
          ),
        )}
      </ul>
      <div ref={end} />
    </div>
  );
}
