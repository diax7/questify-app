"use client";

import type { Language, MatrixRow } from "@questify/shared";
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import { rowId } from "#src/components/console/TextRows.tsx";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { listingOf, readAhead, textsWith, type Place } from "#src/lib/console-texts.ts";
import {
  isSameBody,
  keyPath,
  readSavedRow,
  undoBody,
  type RowBody,
} from "#src/lib/console-translations.ts";
import { wordsTyped } from "#src/lib/find-text.ts";
import { translatorFor } from "#src/lib/language.ts";
import { byName, partsOf, type Part } from "#src/lib/text-screens.ts";
import type { useChangedTexts } from "#src/lib/use-changed-texts.ts";
import { hasUnsaved } from "#src/lib/use-leave-guard.ts";
import type { ListFilter } from "#src/ui/ListToolbar.tsx";

type Rows = readonly MatrixRow[];

/**
 * What the page shows of the texts, by screen, and one name for all that narrows them. The screens stand in the order of
 * their names, in a search in the order of what was found. Null until the changed texts are read. The typing in the
 * search never waits for the list.
 */
export function useListing(
  language: Language,
  changed: Rows | null,
  place: Place,
  { show, query }: ListFilter,
) {
  const texts = useMemo(() => (changed === null ? null : textsWith(changed)), [changed]);
  const looked = useDeferredValue(query);
  const listing = useMemo(
    () => (texts === null ? null : listingOf(texts, { place, show, query: looked })),
    [texts, place, show, looked],
  );
  const words = useMemo(() => wordsTyped(looked), [looked]);
  const parts = useMemo(() => {
    const found = listing === null ? null : partsOf(place, listing.rows);
    return found === null || words.length > 0
      ? found
      : byName(language, translatorFor(language), found);
  }, [language, listing, place, words]);
  useEffect(() => {
    if (texts === null) {
      return undefined;
    }
    const soon = setTimeout(() => readAhead(texts.rows), 300);
    return () => clearTimeout(soon);
  }, [texts]);
  return { texts, listing, parts, words, name: [place, show, looked].join(" ") };
}

/**
 * The one open text, and the question before anything typed in it would go. When the list is narrowed to something else
 * (`name`), an open row with nothing typed in it closes; one that holds something stays, and is `first` from then on.
 */
export function useOpenText(language: Language, name: string) {
  const [open, setOpen] = useState<Readonly<{ key: string; list: string }> | null>(null);
  const [typed, setTyped] = useState(false);
  const { ask, dialog } = useConfirmation(language);
  const first = open !== null && open.list !== name;
  if (first && !typed) {
    setOpen(null);
  }
  const guarded = useCallback(
    (step: () => void) => {
      if (!hasUnsaved()) {
        step();
        return;
      }
      const t = translatorFor(language);
      ask({
        title: t("setup.unsaved.title"),
        body: t("common.unsavedBody"),
        confirmLabel: t("setup.unsaved.confirm"),
        tone: "danger",
        // The question gives the focus back when it goes, so the step waits for that.
        run: () => {
          requestAnimationFrame(step);
        },
      });
    },
    [ask, language],
  );
  const show = useCallback((key: string) => setOpen({ key, list: name }), [name]);
  const close = useCallback(
    (key?: string) => setOpen((now) => (key === undefined || now?.key === key ? null : now)),
    [],
  );
  return { open: open?.key ?? null, first, show, close, setTyped, guarded, dialog };
}

/**
 * Tells the styles how high the bar with the search is (`--bar`): the names of the screens come to a stop under it, and it
 * takes a second line where a filter's name is long or somebody reads with larger letters.
 */
export function useBarHeight(): RefObject<HTMLDivElement | null> {
  const bar = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const drawn = bar.current;
    if (drawn === null) {
      return undefined;
    }
    const measure = () =>
      drawn.parentElement?.style.setProperty("--bar", `${drawn.getBoundingClientRect().height}px`);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(drawn);
    return () => watch.disconnect();
  }, []);
  return bar;
}

/** Another list starts at its top: after a search, a filter or another place nobody is left far down in the old one. */
export function useFromTheTop(name: string): RefObject<HTMLDivElement | null> {
  const top = useRef<HTMLDivElement>(null);
  const before = useRef(name);
  useLayoutEffect(() => {
    const another = before.current !== name;
    before.current = name;
    if (another && (top.current?.getBoundingClientRect().top ?? 0) < 0) {
      top.current?.scrollIntoView({ block: "start" });
    }
  }, [name]);
  return top;
}

/** Puts the focus on what a row does, or on the row itself when there is nothing to press in it. */
function focusOn(row: HTMLElement | null): void {
  const target = row?.querySelector<HTMLElement>("button") ?? row;
  if (row !== null && target === row) {
    row.tabIndex = -1;
  }
  (target ?? document.querySelector<HTMLElement>("main h1"))?.focus();
}

/**
 * After a way out of a row the focus is on that row again, or on the one after it when it left the list: a change taken
 * back while only changed texts are shown. To be called together with what closes the row or changes the list.
 */
export function useFocusOnRow(parts: readonly Part[]): (key: string) => void {
  const [about, setAbout] = useState<Readonly<{ key: string; had: Rows }> | null>(null);
  useEffect(() => {
    if (about === null) {
      return;
    }
    setAbout(null);
    if (document.activeElement !== document.body) {
      return;
    }
    const at = Math.max(
      0,
      about.had.findIndex(({ key }) => key === about.key),
    );
    const next = [...about.had.slice(at), ...about.had.slice(0, at).toReversed()].find(
      ({ key }) => document.getElementById(rowId(key)) !== null,
    );
    focusOn(next === undefined ? null : document.getElementById(rowId(next.key)));
  }, [about]);
  return (key) => setAbout({ key, had: parts.flatMap(({ rows }) => rows) });
}

/**
 * One change to a text: "Saved", with the way back where there is one, and the row as the server holds it from then on.
 */
export function useTextChange(
  language: Language,
  { reload, keep }: Pick<ReturnType<typeof useChangedTexts>, "reload" | "keep">,
  done: (key: string) => void,
) {
  const { busy, change } = useChange(language, "");
  const put = async (row: MatrixRow, payload: RowBody): Promise<void> => {
    let now = row;
    const before = undoBody(row, payload);
    const asked = { method: "PUT", path: keyPath(row.key), payload } as const;
    const undo = isSameBody(before, payload) ? undefined : () => void put(now, before);
    const result = await change(asked, undefined, undo);
    if (result === null) {
      return;
    }
    const saved = readSavedRow(result.body);
    if (saved === undefined) {
      await reload();
    } else {
      now = saved;
      keep(saved);
    }
    done(row.key);
  };
  return { busy, put };
}
