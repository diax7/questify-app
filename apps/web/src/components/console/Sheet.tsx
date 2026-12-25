import { formatNumber, type Language } from "@questify/shared";
import type { ReactNode } from "react";
import styles from "#src/components/console/sheet.module.css";
import { PlaceLink } from "#src/ui/address.tsx";

/** A number of a table; none at all steps back, so what is there stands out. */
export function Amount({ language, of }: Readonly<{ language: Language; of: number }>) {
  return <span className={of === 0 ? styles.none : undefined}>{formatNumber(of, language)}</span>;
}

/** A word where a table has no number, such as "Off". */
export function NoAmount({ children }: Readonly<{ children: ReactNode }>) {
  return <span className={styles.none}>{children}</span>;
}

/** One row: what it is about, which leads on where there is more of it, and its numbers in the order of the columns. */
export function SheetRow({
  title,
  href,
  children,
  ...rest
}: Readonly<{ title: string; href?: string | undefined; children: readonly ReactNode[] }>) {
  const name = <bdi>{title}</bdi>;
  return (
    <tr {...rest}>
      <th scope="row">{href === undefined ? name : <PlaceLink href={href}>{name}</PlaceLink>}</th>
      {children.map((cell, place) => (
        // The cells of a row stand in the order of the columns and never move.
        // oxlint-disable-next-line react/no-array-index-key
        <td key={place}>{cell}</td>
      ))}
    </tr>
  );
}

/**
 * Many things compared by the same numbers: one row each, the names always in view. It scrolls inside its own box where
 * the columns need more room than the page has, by keyboard too.
 */
export function Sheet({
  label,
  first,
  columns,
  words = false,
  children,
}: Readonly<{
  /** What the numbers are, for a screen reader. */
  label: string;
  /** What the rows are, over their names. */
  first: string;
  columns: readonly string[];
  /** Its columns hold words, which start where their heading does. */
  words?: boolean;
  /** `SheetRow`s. */
  children: ReactNode;
}>) {
  return (
    <div
      className={styles.sheet}
      data-words={words ? "" : undefined}
      role="group"
      aria-label={label}
      tabIndex={0}
    >
      <table>
        <thead>
          <tr>
            <th scope="col">{first}</th>
            {columns.map((name) => (
              <th key={name} scope="col">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
