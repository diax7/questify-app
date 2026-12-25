"use client";

import type { ReactNode } from "react";
import styles from "#src/components/run/run.module.css";
import { PlaceLink } from "#src/ui/address.tsx";
import { nameInfo } from "#src/ui/name-info.ts";

export type Count = Readonly<{
  label: string;
  /** Null while it is on its way: its place is kept, so nothing moves when it comes. */
  value: string | null;
  /** What to say of a number that could not be read: a dash stands for it. */
  lost?: string | undefined;
  /** The most there can be. */
  most?: string | undefined;
  /** What part of all it is, "54%", small beside it. */
  part?: string | undefined;
  info?: ReactNode;
  /** The page behind the number, or a drawer of this one; without it the number is only read. */
  href?: string;
  /** Somebody waits here for the team. */
  waits?: boolean;
}>;

/** What stands in the number's place. */
function Written({ value, most, part }: Pick<Count, "value" | "most" | "part">) {
  return (
    <>
      {value ?? "–"}
      {most === undefined ? null : <small>/ {most}</small>}
      {part === undefined ? null : (
        <small>
          <bdi dir="ltr">{part}</bdi>
        </small>
      )}
    </>
  );
}

/** One number; its whole place in the card opens the page behind it. */
function OneNumber({ label, value, lost, most, part, info, href, waits = false }: Count) {
  const read = value ?? lost;
  return (
    <li className={styles.number} data-waits={waits ? "" : undefined}>
      <span className={styles.numberName}>
        {label}
        {nameInfo(info, label)}
      </span>
      {read === undefined ? (
        <span className={styles.numberValue} data-coming="" />
      ) : href === undefined ? (
        <span className={styles.numberValue}>
          <Written value={value} most={most} part={part} />
        </span>
      ) : (
        <PlaceLink
          className={`${styles.numberValue} ${styles.numberLink}`}
          href={href}
          aria-label={`${label}: ${most === undefined ? read : `${read} / ${most}`}`}
        >
          <Written value={value} most={most} part={part} />
        </PlaceLink>
      )}
    </li>
  );
}

/**
 * The numbers of an event in one card, small enough to read at a glance on a phone. `flat` is for a card that is there
 * already: the lines between the numbers stay, the box goes. `row` keeps four of them in one row on a phone as well, for a
 * page whose list has to start on the first screen.
 */
export function NumberStrip({
  label,
  numbers,
  flat = false,
  row = false,
}: Readonly<{ label: string; numbers: readonly Count[]; flat?: boolean; row?: boolean }>) {
  return (
    <ul
      className={styles.numbers}
      aria-label={label}
      data-flat={flat ? "" : undefined}
      data-row={row ? "" : undefined}
    >
      {numbers.map((number) => (
        <OneNumber key={number.label} {...number} />
      ))}
    </ul>
  );
}
