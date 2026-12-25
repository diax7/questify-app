import type { CSSProperties, ReactNode } from "react";
import { StateView } from "#src/ui/StateView.tsx";
import styles from "#src/ui/surface.module.css";

type Tone = "neutral" | "info" | "success" | "warning" | "danger";

const BADGE: Record<Tone, string> = {
  neutral: styles.badge,
  info: `${styles.badge} ${styles.badgeInfo}`,
  success: `${styles.badge} ${styles.badgeSuccess}`,
  warning: `${styles.badge} ${styles.badgeWarning}`,
  danger: `${styles.badge} ${styles.badgeDanger}`,
};

/** A short state word: Draft, Live, Owner. `bare` is its dot and the word, where a chip would be one box too many. */
export function Badge({
  tone = "neutral",
  bare = false,
  children,
  ...rest
}: Readonly<{ tone?: Tone; bare?: boolean; children: ReactNode }>) {
  return (
    <span className={bare ? `${BADGE[tone]} ${styles.badgeBare}` : BADGE[tone]} {...rest}>
      {children}
    </span>
  );
}

const NOTICE: Record<Exclude<Tone, "neutral">, string> = {
  info: `${styles.notice} ${styles.noticeInfo}`,
  success: `${styles.notice} ${styles.noticeSuccess}`,
  warning: `${styles.notice} ${styles.noticeWarning}`,
  danger: `${styles.notice} ${styles.noticeDanger}`,
};

/**
 * A message in the flow of the page. A refusal is `danger` with `role="alert"`; a saved change is `success` with
 * `role="status"`; the role is the caller's, since only the caller knows whether it is news.
 */
export function Notice({
  tone = "info",
  role,
  id,
  as: Tag = "p",
  labelledBy,
  children,
  ...rest
}: Readonly<{
  tone?: Exclude<Tone, "neutral">;
  role?: "alert" | "status" | "note";
  id?: string;
  /** `div` for a notice with a list or a heading inside. */
  as?: "p" | "div";
  labelledBy?: string;
  children: ReactNode;
}>) {
  return (
    <Tag className={NOTICE[tone]} role={role} id={id} aria-labelledby={labelledBy} {...rest}>
      {children}
    </Tag>
  );
}

/**
 * A bar showing how far something has come, from the start of the reading direction. With `reading` it is a named
 * progress bar for a screen reader; without, it only draws a share (a preview) and is hidden from one.
 */
export function Meter({
  share,
  reading,
}: Readonly<{
  /** 0 to 1. */
  share: number;
  reading?: Readonly<{ label: string; now: number; max: number; text: string }>;
}>) {
  const props =
    reading === undefined
      ? { "aria-hidden": true as const }
      : {
          role: "progressbar" as const,
          "aria-label": reading.label,
          "aria-valuemin": 0,
          "aria-valuemax": reading.max,
          "aria-valuenow": reading.now,
          "aria-valuetext": reading.text,
        };
  return (
    <div className={styles.meter} {...props}>
      <div className={styles.meterFill} style={{ inlineSize: `${Math.round(share * 100)}%` }} />
    </div>
  );
}

/**
 * The older pages' empty state, now drawn by `StateView`. A page that is rebuilt calls `StateView` itself, with the
 * picture of its place, and this goes with its last user (R21).
 */
export function EmptyState({
  children,
  action,
}: Readonly<{ children: ReactNode; action?: ReactNode }>) {
  return <StateView title={children} action={action} />;
}

/** Secondary text: a hint, a date, a count. */
export function Muted({
  as: Tag = "p",
  id,
  role,
  dir,
  children,
  ...rest
}: Readonly<{
  as?: "p" | "span";
  id?: string;
  role?: "status";
  dir?: "ltr" | "rtl" | "auto";
  children: ReactNode;
}>) {
  return (
    <Tag className={styles.muted} id={id} role={role} dir={dir} {...rest}>
      {children}
    </Tag>
  );
}

/** Text only a screen reader reads; an `id` lets a control point at it with `aria-describedby`. */
export function ScreenReaderOnly({ id, children }: Readonly<{ id?: string; children: ReactNode }>) {
  return (
    <span className={styles.srOnly} id={id}>
      {children}
    </span>
  );
}

/** A round chip of one colour beside a choice's name (the event's accent picker); decorative, so the name is what is read. */
export function Swatch({ color }: Readonly<{ color: string }>) {
  return (
    <span
      className={styles.swatch}
      style={{ "--swatch": color } as CSSProperties}
      aria-hidden="true"
    />
  );
}
