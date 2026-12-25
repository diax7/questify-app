"use client";

import type { Language } from "@questify/shared";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { translatorFor } from "#src/lib/language.ts";
import { afterAddress, afterSending, startWith } from "#src/lib/typed-address.ts";
import { addressWith } from "#src/ui/address.tsx";
import { Button } from "#src/ui/Button.tsx";
import { ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import { given } from "#src/ui/given.ts";
import { Icon } from "#src/ui/Icon.tsx";
import styles from "#src/ui/list.module.css";
import { MenuPanel, useMenu } from "#src/ui/Menu.tsx";
import { StateView } from "#src/ui/StateView.tsx";

/** A list of fewer rows is read faster than it is searched. */
export const SEARCH_FROM = 8;
/** As many filters as a phone can show side by side; more are one choice there. */
const CHIPS_ON_A_PHONE = 3;
/** Safari allows about a hundred address changes in half a minute, so the address follows the typing at a distance. */
const ADDRESS_MS = 300;

export type ListFilter = Readonly<{
  /** The chosen filter, "all" without one. */
  show: string;
  query: string;
  setShow: (key: string) => void;
  setQuery: (text: string) => void;
  clear: () => void;
  /** Whether anything narrows the list, for telling "no matches" from "nothing here yet". */
  active: boolean;
}>;

/**
 * What narrows a list: a filter and a search, kept in the address (`?show=paused&q=lantern`), so a reload, a link and the
 * Back button bring the same list. With `personal` the search stays out of the address: names, phone numbers and emails
 * of people never go into one.
 */
export function useListFilter({
  personal = false,
}: Readonly<{ personal?: boolean }> = {}): ListFilter {
  const pathname = usePathname();
  const params = useSearchParams();
  const show = params.get("show") ?? "all";
  const kept = personal ? "" : (params.get("q") ?? "");
  const [box, setBox] = useState(() => startWith(kept));
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  if (box.address !== kept) {
    setBox(afterAddress(box, kept));
  }
  useEffect(() => () => clearTimeout(timer.current), []);
  const write = useCallback(
    (changes: Readonly<Record<string, string | null>>) =>
      window.history.replaceState(
        null,
        "",
        addressWith(pathname, new URLSearchParams(window.location.search), changes),
      ),
    [pathname],
  );
  const send = (text: string, others: Readonly<Record<string, string | null>> = {}) => {
    if ((new URLSearchParams(window.location.search).get("q") ?? "") !== text) {
      setBox((now) => afterSending(now, text));
    }
    write({ ...others, q: text });
  };
  const setQuery = (text: string) => {
    setBox((now) => ({ ...now, text }));
    if (!personal) {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => send(text), ADDRESS_MS);
    }
  };
  return {
    show,
    query: box.text,
    setShow: (key) => write({ show: key === "all" ? null : key }),
    setQuery,
    clear: () => {
      clearTimeout(timer.current);
      setBox((now) => ({ ...now, text: "" }));
      send("", { show: null });
    },
    active: show !== "all" || box.text.trim() !== "",
  };
}

export type FilterChip = Readonly<{ key: string; label: string; count?: number | undefined }>;

type FiltersProps = Readonly<{ label: string; chips: readonly FilterChip[]; list: ListFilter }>;

/**
 * The filters, with how many rows each has. A filter that would show nothing is left out, unless it is on. On a phone
 * more than three of them are one button that says the chosen one, and so are fewer when the page asks for it; the style
 * sheet shows the one or the other.
 */
function Filters({ label, chips, list, one }: FiltersProps & Readonly<{ one: boolean }>) {
  const shown = chips.filter(
    (chip) => chip.key === "all" || chip.key === list.show || chip.count !== 0,
  );
  if (shown.length < 2) {
    return null;
  }
  const many = one || shown.length > CHIPS_ON_A_PHONE;
  return (
    <>
      <Chips label={label} chips={shown} list={list} many={many} />
      {many ? <Choice label={label} chips={shown} list={list} /> : null}
    </>
  );
}

const Count = ({ of }: Readonly<{ of: number | undefined }>) =>
  of === undefined ? null : <span className={styles.count}>{of}</span>;

function Chips({ label, chips, list, many }: FiltersProps & Readonly<{ many: boolean }>) {
  return (
    <div role="group" aria-label={label} className={styles.chips} data-many={many ? "" : undefined}>
      {chips.map((chip) => (
        <button
          key={chip.key}
          type="button"
          className={styles.chip}
          aria-pressed={chip.key === list.show}
          onClick={() => list.setShow(chip.key)}
        >
          {chip.label}
          <Count of={chip.count} />
        </button>
      ))}
    </div>
  );
}

function Choice({ label, chips, list }: FiltersProps) {
  const { menu, trigger } = useMenu();
  // An address with a filter nobody knows shows the whole list.
  const chosen = chips.find(({ key }) => key === list.show) ?? chips[0];
  return (
    <div className={styles.choice}>
      <button type="button" className={styles.choose} {...trigger}>
        <ScreenReaderOnly>{label}: </ScreenReaderOnly>
        {chosen?.label}
        <Count of={chosen?.count} />
        <Icon name="chevron" mirror={false} />
      </button>
      <MenuPanel
        menu={menu}
        name={label}
        title={label}
        side="start"
        sections={[
          {
            items: chips.map((chip) => ({
              label: chip.label,
              state: <Count of={chip.count} />,
              on: chip.key === chosen?.key,
              select: () => list.setShow(chip.key),
            })),
          },
        ]}
      />
    </div>
  );
}

/** The search over a list. */
function Finder({
  language,
  label = translatorFor(language)("studio.list.search"),
  list,
}: Readonly<{ language: Language; label: string | undefined; list: ListFilter }>) {
  return (
    <search className={styles.find}>
      <Icon name="search" />
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        autoComplete="off"
        value={list.query}
        onChange={(typed) => list.setQuery(typed.currentTarget.value)}
      />
    </search>
  );
}

/** What a page puts among the tools itself; no box for nothing. */
const Own = ({ className, children }: Readonly<{ className: string; children: ReactNode }>) =>
  given(children) ? <div className={className}>{children}</div> : null;

/**
 * What stands between a page's header and its list: a search from eight rows on, the way to a part of the list, the
 * filters with their counts (on a phone one choice, when they are more than three), and at most one more action. `list`
 * is `useListFilter()`; the page itself decides which rows pass (`findsText`).
 */
export function ListToolbar({
  language,
  list,
  total,
  filters = [],
  oneChoice = false,
  searchLabel,
  jump,
  action,
}: Readonly<{
  language: Language;
  list: ListFilter;
  /** How many rows there are before anything narrows them. */
  total: number;
  /** The first is `{ key: "all", … }`. */
  filters?: readonly FilterChip[];
  /** On a phone the filters are one choice, however few: their names are the event's own, or `jump` shares their line. */
  oneChoice?: boolean;
  /** What the search looks for, when "Search" alone would not say. */
  searchLabel?: string;
  /** One button that leads to a part of a long list; it narrows nothing. */
  jump?: ReactNode;
  action?: ReactNode;
}>) {
  const t = translatorFor(language);
  const searches = total >= SEARCH_FROM || list.query !== "";
  if (!searches && filters.length < 2 && ![jump, action].some(given)) {
    return null;
  }
  return (
    <div className={styles.tools}>
      {searches ? <Finder language={language} label={searchLabel} list={list} /> : null}
      <Own className={styles.jump}>{jump}</Own>
      <Filters label={t("studio.list.filter")} chips={filters} list={list} one={oneChoice} />
      <Own className={styles.extra}>{action}</Own>
    </div>
  );
}

/** What a list shows when the search or the filter leaves nothing of it. */
export function NoMatch({ language, list }: Readonly<{ language: Language; list: ListFilter }>) {
  const t = translatorFor(language);
  return (
    <StateView
      art="guide-search"
      title={t("studio.list.noMatch")}
      action={<Button onClick={list.clear}>{t("studio.list.clear")}</Button>}
    />
  );
}
