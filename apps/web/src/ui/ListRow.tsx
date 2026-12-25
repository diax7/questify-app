"use client";

import type { Language } from "@questify/shared";
import { Children, createContext, useContext, type ReactNode } from "react";
import { WEB_ART, type WebArtName } from "#src/lib/art-names.ts";
import { PlaceLink } from "#src/ui/address.tsx";
import { ArtImage } from "#src/ui/ArtImage.tsx";
import { given } from "#src/ui/given.ts";
import { Icon, type IconName } from "#src/ui/Icon.tsx";
import styles from "#src/ui/list.module.css";
import type { MenuItems } from "#src/ui/Menu.tsx";
import { RowMenu } from "#src/ui/RowMenu.tsx";

/** Whether the rows stand in a short list, which has no room for a figure's own column. */
const InShortList = createContext(false);

/** A mark of the list for its styles: there when it is on. */
const marked = (on: boolean): "" | undefined => (on ? "" : undefined);

/** The box a list of `ListRow`s stands in: one level, its rows divided by lines, their columns in line with each other. */
export function List({
  label,
  ordered = false,
  short = false,
  long = false,
  flat = false,
  children,
}: Readonly<{
  /** The list's name for a screen reader, when no heading right above it names it. */
  label?: string;
  /** For rows whose order means something: a ranking, an order players see. */
  ordered?: boolean;
  /** For a list that stands beside something else: a row's name and facts share one line, cut where the room ends. */
  short?: boolean;
  /** For names that are sentences: on a phone only the menu stands beside them, and the figure ends the line under them. */
  long?: boolean;
  /** For a list in a box that is there already: it draws none of its own, lines part its rows. */
  flat?: boolean;
  children: ReactNode;
}>) {
  const Tag = ordered ? "ol" : "ul";
  return (
    <InShortList.Provider value={short}>
      <div className={styles.box}>
        <Tag
          className={styles.list}
          aria-label={label}
          data-short={marked(short)}
          data-long={marked(long)}
          data-flat={marked(flat)}
        >
          {children}
        </Tag>
      </div>
    </InShortList.Provider>
  );
}

type Leading = Readonly<{
  /** The app's picture of the thing: a quest's type, a session's kind. */
  art?: WebArtName | undefined;
  icon?: IconName | undefined;
  /** Its own picture, when it has one: a photo, an `Avatar`. */
  picture?: ReactNode;
}>;

function Lead({ art, icon, picture }: Leading) {
  if (given(picture)) {
    return <span className={styles.lead}>{picture}</span>;
  }
  if (art !== undefined) {
    return (
      <span className={styles.lead}>
        <ArtImage src={WEB_ART[art]} width={44} height={44} loading="lazy" />
      </span>
    );
  }
  return icon === undefined ? null : (
    <span className={`${styles.lead} ${styles.glyph}`}>
      <Icon name={icon} />
    </span>
  );
}

/**
 * Short facts in a line, apart by a dot; each keeps its own direction, so "50 نقطة" and "Scan" never swap places, while
 * the dot before it stays on the page's side. A fact that is `null`, `undefined`, `false` or empty is left out.
 */
export function Facts({ facts }: Readonly<{ facts: readonly ReactNode[] }>) {
  const shown = facts.filter((fact) => given(fact) && fact !== "");
  return shown.length === 0 ? null : (
    <span className={styles.facts}>
      <span>
        {Children.map(shown, (fact) => (
          <span>
            <bdi>{fact}</bdi>
          </span>
        ))}
      </span>
    </span>
  );
}

/** The row's facts, and its figure in a column of its own; a short list has the figure as the last of the facts. */
function RowFacts({ facts, figure }: Readonly<{ facts: readonly ReactNode[]; figure: ReactNode }>) {
  const short = useContext(InShortList);
  return (
    <>
      <Facts facts={short ? [...facts, figure] : facts} />
      {short || !given(figure) ? null : (
        <span className={styles.figure}>
          <bdi>{figure}</bdi>
        </span>
      )}
    </>
  );
}

/** Somebody's own words, in the direction of their language. */
function Quote({ text = "" }: Readonly<{ text: string | undefined }>) {
  return text === "" ? null : (
    <p className={styles.quote} dir="auto">
      {text}
    </p>
  );
}

/** What a row unfolds under itself: the id of that part, whether it is there now, and the press that changes it. */
type Unfolds = Readonly<{ id: string; opened: boolean; toggle: () => void }>;

/** The row's name; when it opens something, its press area covers the whole row. */
function RowName({
  title,
  href,
  opens,
}: Readonly<{ title: string; href: string | undefined; opens: Unfolds | undefined }>) {
  const name = <bdi>{title}</bdi>;
  if (opens !== undefined) {
    return (
      <button
        type="button"
        className={styles.open}
        aria-expanded={opens.opened}
        aria-controls={opens.opened ? opens.id : undefined}
        onClick={opens.toggle}
      >
        {name}
        <Icon name="chevron" />
      </button>
    );
  }
  return href === undefined ? (
    <strong>{name}</strong>
  ) : (
    <PlaceLink href={href} className={styles.open}>
      {name}
    </PlaceLink>
  );
}

/** The row's menu, or only the place of one. */
function RowEnd({
  room = false,
  ...menu
}: Readonly<{ language: Language; title: string; items: MenuItems; room: boolean | undefined }>) {
  return (
    <div className={styles.menu}>
      {room ? <span className={styles.room} /> : <RowMenu {...menu} />}
    </div>
  );
}

/**
 * One row of a list: a picture, the name, a state, a few facts, the one action people use most, and a menu with the rest.
 * The name is the link and its press area covers the whole row, so pressing anywhere opens it. On a phone it is two lines:
 * picture, name, figure and menu, then the facts and the button.
 */
export function ListRow({
  language,
  title,
  href,
  opens,
  state,
  facts = [],
  figure,
  quote,
  action,
  menu = [],
  menuRoom,
  current = false,
  tight = false,
  ...lead
}: Leading &
  Readonly<{
    language: Language;
    title: string;
    /** The page or the drawer (`useDrawerAddress().editHref(id)`) this row opens. */
    href?: string | undefined;
    /** What it unfolds in place instead, drawn by its caller as the next `li`. */
    opens?: Unfolds | undefined;
    /** A `Badge`, for a state other than the usual one: Paused, Draft. */
    state?: ReactNode;
    /** Short texts or numbers: "Quiz", "30 points", "96 done". */
    facts?: readonly ReactNode[];
    /**
     * The one short thing that is compared down the list: how long somebody waits, how many points. It has a column of its
     * own, where all of them end under each other; on a phone it ends the name's line.
     */
    figure?: ReactNode;
    /** What somebody wrote, or why the row is here: a line of its own under the name, which ends in "…" where the room does. */
    quote?: string | undefined;
    /** One small `Button`. Everything else goes into `menu`. */
    action?: ReactNode;
    menu?: MenuItems;
    /** No menu, but its place stays free: the rows of the list under its own have one, and all switches share a line. */
    menuRoom?: boolean;
    /** The row whose drawer is open. */
    current?: boolean;
    /** Its action is a switch or a sign, small enough to stay on the name's line on a phone. */
    tight?: boolean;
  }>) {
  return (
    <li
      className={styles.row}
      data-current={current ? "" : undefined}
      data-tight={tight ? "" : undefined}
    >
      <Lead {...lead} />
      <div className={styles.name}>
        <RowName title={title} href={href} opens={opens} />
        {state}
      </div>
      <RowFacts facts={facts} figure={figure} />
      <Quote text={quote} />
      {given(action) ? <div className={styles.action}>{action}</div> : null}
      <RowEnd language={language} title={title} items={menu} room={menuRoom} />
    </li>
  );
}
