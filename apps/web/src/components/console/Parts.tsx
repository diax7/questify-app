import type { Language } from "@questify/shared";
import { useId, type ReactNode } from "react";
import styles from "#src/components/console/console.module.css";
import { translatorFor } from "#src/lib/language.ts";
import { Button } from "#src/ui/Button.tsx";
import { given } from "#src/ui/given.ts";
import { SubHeading } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";

/**
 * A page about one thing: who or what it is at the start, what happens with it beside that; one under the other where
 * there is no room for both. A decision about it (`under`) stands below the first where there are two, else at the end,
 * after everything it is about.
 */
export function Split({
  side,
  sideLast = false,
  under,
  children,
}: Readonly<{
  side: ReactNode;
  /** The side only draws what the rest says: it stands at the end, so it is read after it at every width. */
  sideLast?: boolean;
  under?: ReactNode;
  children: ReactNode;
}>) {
  const aside = <div className={styles.column}>{side}</div>;
  return (
    <div className={styles.page}>
      <div
        className={styles.split}
        data-under={given(under) ? "" : undefined}
        data-last={sideLast ? "" : undefined}
      >
        {sideLast ? null : aside}
        <div className={styles.column}>{children}</div>
        {sideLast ? aside : null}
        {given(under) ? <div className={styles.column}>{under}</div> : null}
      </div>
    </div>
  );
}

/** What a search or a filter left when it left nothing: the fennec still looks, and one press brings the list back. */
export function NothingFound({
  language,
  title,
  searched = true,
  clear,
}: Readonly<{
  language: Language;
  /** Who or what was not found, where the page can say it. */
  title?: string;
  /** Words were searched for; else only a filter narrows the list. */
  searched?: boolean;
  clear: () => void;
}>) {
  const t = translatorFor(language);
  return (
    <StateView
      art="guide-search"
      title={title ?? t("studio.list.noMatch")}
      action={
        <Button onClick={clear}>{t(searched ? "hq.search.clear" : "studio.list.clear")}</Button>
      }
    />
  );
}

/** A named part of a page whose content has its own box (a `List`): its heading, how many, and one thing beside it. */
export function Part({
  title,
  count,
  state,
  info,
  action,
  children,
}: Readonly<{
  title: string;
  /** How many there are, already formatted. */
  count?: string;
  /** How it stands, beside its name: a `Badge`. */
  state?: ReactNode;
  /** An `infoTip` for a rule that needs one. */
  info?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}>) {
  const id = useId();
  return (
    <section className={styles.part} aria-labelledby={id}>
      <div className={styles.partHead}>
        <SubHeading as="h2" id={id}>
          {title}
          {count === undefined ? null : <span className={styles.count}> {count}</span>}
        </SubHeading>
        {info}
        {state}
        {given(action) ? <div className={styles.partAction}>{action}</div> : null}
      </div>
      {children}
    </section>
  );
}
