"use client";

import type { Language, MessageKey } from "@questify/shared";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { EntryFaultScope } from "#src/components/FieldFault.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { focusFieldIn } from "#src/lib/focus-field.ts";
import { moveWithin, numbered } from "#src/lib/home-content-editor.ts";
import { IconButton } from "#src/ui/IconControl.tsx";
import { Card, SubHeading } from "#src/ui/Section.tsx";
import surface from "#src/ui/surface.module.css";

/** The words for an entry's three buttons; each takes the entry's number as `{n}`. */
export type EntryNames = Readonly<{
  earlier: MessageKey;
  later: MessageKey;
  remove: MessageKey;
}>;

/** Move earlier, move later and remove, for one entry of a list (a slide, a link, a question, a part of the page). */
function EntryTools({
  id,
  language,
  names,
  n,
  last,
  onMove,
  onRemove,
}: Readonly<{
  /** The entry's id; the two moves are found by it when the focus goes along with a moved entry. */
  id: string;
  language: Language;
  names: EntryNames;
  n: number;
  last: boolean;
  onMove: (step: -1 | 1) => void;
  onRemove: () => void;
}>) {
  const t = useTranslator(language);
  return (
    <div className={surface.toolbar}>
      <IconButton
        id={`${id}-earlier`}
        icon="arrowUp"
        label={t(names.earlier, { n })}
        disabled={n === 1}
        onClick={() => onMove(-1)}
      />
      <IconButton
        id={`${id}-later`}
        icon="arrowDown"
        label={t(names.later, { n })}
        disabled={last}
        onClick={() => onMove(1)}
      />
      <IconButton icon="trash" label={t(names.remove, { n })} onClick={() => onRemove()} />
    </div>
  );
}

/** What stands at an id and can take the focus now. */
const standing = (id: string): HTMLElement | null =>
  document.querySelector<HTMLElement>(`#${CSS.escape(id)}:not([disabled])`);

/** The press that has just added an entry: on a button under the list, or on one that went with it at the limit. */
const pressedUnder = (footer: HTMLElement | null): boolean =>
  document.activeElement === document.body || footer?.contains(document.activeElement) === true;

/**
 * The entries have no name of their own, so the keyboard would stay at a place while its entry moves on. The focus goes
 * along with a moved entry, to the next one when an entry is taken away, and into the first field of a new one.
 */
function useEntryFocus(id: string, count: number) {
  const footer = useRef<HTMLDivElement>(null);
  const before = useRef(count);
  const next = useRef<readonly string[] | null>(null);
  useEffect(() => {
    const grown = count > before.current;
    before.current = count;
    const wanted = next.current;
    next.current = null;
    if (wanted !== null) {
      const found = wanted.map(standing).find((element) => element !== null);
      (found ?? footer.current?.querySelector("button"))?.focus();
    } else if (grown && pressedUnder(footer.current)) {
      focusFieldIn(() => document.getElementById(`${id}-${count - 1}`)?.closest("section") ?? null);
    }
  });
  return {
    footer,
    moved: (to: number, step: -1 | 1) => {
      const ways = step === -1 ? ["earlier", "later"] : ["later", "earlier"];
      next.current = ways.map((way) => `${id}-${to}-${way}`);
    },
    removed: (index: number) => {
      next.current = [`${id}-${index}`, `${id}-${index - 1}`];
    },
  };
}

/**
 * The entries have no name of their own, so each gets a number that goes along when it moves. What is under way in an entry,
 * like a picture on its way up, then ends in that entry, and nowhere once it has been taken away.
 */
function useOwnEntries<T>(entries: readonly T[], onChange: (next: T[]) => void) {
  const [known, setKnown] = useState<readonly number[]>([]);
  const numbers = numbered(known, entries.length);
  const now = useRef({ numbers, entries });
  useEffect(() => {
    now.current = { numbers, entries };
  });
  return {
    numbers,
    replaceAt: (index: number) => (next: T) => {
      const at = now.current.numbers.findIndex((number) => number === numbers[index]);
      if (at === -1) return;
      onChange(now.current.entries.map((entry, position) => (position === at ? next : entry)));
    },
    move: (index: number, step: -1 | 1) => {
      setKnown(moveWithin(numbers, index, step));
      onChange(moveWithin(entries, index, step));
    },
    remove: (index: number) => {
      setKnown(numbers.filter((_number, position) => position !== index));
      onChange(entries.filter((_entry, position) => position !== index));
    },
  };
}

/**
 * A list of entries with the same editor each, with move and remove on every entry. `footer` holds the buttons that add one;
 * it is drawn while the list is under its limit.
 */
export function EntryList<T>({
  language,
  entries,
  limit,
  heading,
  names,
  footer,
  onChange,
  children,
}: Readonly<{
  language: Language;
  entries: readonly T[];
  limit: number;
  heading: (entry: T, n: number) => string;
  names: EntryNames;
  footer: ReactNode;
  onChange: (next: T[]) => void;
  children: (entry: T, replace: (next: T) => void) => ReactNode;
}>) {
  const id = useId();
  const focus = useEntryFocus(id, entries.length);
  const own = useOwnEntries(entries, onChange);
  return (
    <>
      {entries.map((entry, index) => (
        <Card key={own.numbers[index]} as="section" aria-labelledby={`${id}-${index}`}>
          <SubHeading id={`${id}-${index}`} tabIndex={-1}>
            {heading(entry, index + 1)}
          </SubHeading>
          <EntryFaultScope index={index}>{children(entry, own.replaceAt(index))}</EntryFaultScope>
          <EntryTools
            id={`${id}-${index}`}
            language={language}
            names={names}
            n={index + 1}
            last={index === entries.length - 1}
            onMove={(step) => {
              focus.moved(index + step, step);
              own.move(index, step);
            }}
            onRemove={() => {
              focus.removed(index);
              own.remove(index);
            }}
          />
        </Card>
      ))}
      {entries.length < limit ? (
        <div ref={focus.footer} className={surface.toolbar}>
          {footer}
        </div>
      ) : null}
    </>
  );
}
