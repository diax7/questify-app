import type { ReactNode, Ref } from "react";
import { AppLink } from "#src/ui/AppLink.tsx";
import { given } from "#src/ui/given.ts";
import { nameInfo } from "#src/ui/name-info.ts";
import { PageState, SisterPages } from "#src/ui/PageState.tsx";
import styles from "#src/ui/surface.module.css";

type HeaderProps = Readonly<{
  /** The picture of what the page is about, when it has one: an event's cover. A strip over the title on a phone. */
  picture?: ReactNode;
  title: ReactNode;
  titleId?: string;
  /** What the browser's tab says when it is not the title: the short name of a legal document. */
  tab?: string;
  titleRef?: Ref<HTMLHeadingElement>;
  /**
   * One `Badge` beside the title. Left out, the page says what its surroundings say (on an event's Overview, how the
   * event stands: Live, Not activated yet); null for no chip at all.
   */
  state?: ReactNode;
  back?: Readonly<{ href: string; label: string }>;
  /** An `InfoTip` beside the title, for a page that truly needs explaining (ADR-370). */
  info?: ReactNode;
  /** A line of facts under the title: a place, a time, an email. Never a sentence that explains the page. */
  meta?: ReactNode;
  /** The page's one main action, a primary `Button`. On a phone it stays at the bottom edge while the page scrolls. */
  primary?: ReactNode;
  /** Other actions beside it, on pages that still show several; a rebuilt page puts them into `menu`. */
  actions?: ReactNode;
  /** A `RowMenu` with everything else that can be done with the page. */
  menu?: ReactNode;
  /**
   * For the pages an evening is run from (a live event's Overview and Control room): on a phone nothing covers their
   * list. The main action stands in the head, beside the title or under it, and the picture is a small one.
   */
  compact?: boolean;
}>;

/**
 * The top of a page, in one order everywhere: an optional way back; the one `h1` with its state and, on the same line, the
 * page's main action and a menu with the rest; a line of facts; the tabs of its sister pages, which the frame knows
 * (`PageTabsScope`). Headings are focusable on route changes; supplying tabIndex at render also keeps focus updates out of
 * hydration.
 */
export function PageHeader({
  back,
  picture,
  actions,
  primary,
  menu,
  compact = false,
  ...text
}: HeaderProps) {
  return (
    <header className={styles.header} data-compact={compact ? "" : undefined}>
      {back === undefined ? null : (
        <div className={styles.headerBack}>
          <AppLink className={styles.back} href={back.href} aria-label={back.label}>
            {back.label}
          </AppLink>
        </div>
      )}
      {given(picture) ? <div className={styles.headerPicture}>{picture}</div> : null}
      <HeaderText {...text} />
      <HeaderTools actions={actions} primary={primary} menu={menu} compact={compact} />
      <SisterPages />
    </header>
  );
}

/** `data-primary-action` marks a main action that stands at a phone's bottom edge: the shell ends the page above it. */
function HeaderTools({
  actions,
  primary,
  menu,
  compact,
}: Readonly<{ compact: boolean }> & Pick<HeaderProps, "actions" | "primary" | "menu">) {
  if (![actions, primary, menu].some(given)) {
    return null;
  }
  return (
    <div className={given(actions) ? styles.toolbar : `${styles.toolbar} ${styles.headerTools}`}>
      {actions}
      {given(primary) ? (
        <div className={styles.primaryAction} data-primary-action={compact ? undefined : ""}>
          {primary}
        </div>
      ) : null}
      {given(menu) ? <div className={styles.headerMenu}>{menu}</div> : null}
    </div>
  );
}

function HeaderText({
  title,
  titleId,
  tab,
  titleRef,
  state,
  info,
  meta,
}: Omit<HeaderProps, "back" | "picture" | "actions" | "primary" | "menu" | "compact">) {
  return (
    <div className={styles.headerText}>
      <div className={styles.titleRow}>
        <h1 id={titleId} className={styles.title} ref={titleRef} tabIndex={-1} data-tab={tab}>
          {title}
        </h1>
        {nameInfo(info, title)}
        {state === undefined ? <PageState /> : state}
      </div>
      {given(meta) ? <div className={styles.meta}>{meta}</div> : null}
    </div>
  );
}
