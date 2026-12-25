import type { ReactNode } from "react";
import { AppLink, type AppLinkProps } from "#src/ui/AppLink.tsx";
import styles from "#src/ui/surface.module.css";

/** A link in running text or a list; `strong` for the name that opens an item (an event in the list). */
export function TextLink({
  strong = false,
  className,
  ...props
}: AppLinkProps & Readonly<{ strong?: boolean }>) {
  return (
    <AppLink
      {...props}
      className={[styles.link, strong ? styles.linkStrong : "", className]
        .filter(Boolean)
        .join(" ")}
    />
  );
}

/** Text an organizer typed, shown as written: its line breaks kept, long words broken, never read as markup. */
export function Prose({
  dir,
  lang,
  children,
  ...rest
}: Readonly<{
  /** For a control that is described by this text (`aria-describedby`). */
  id?: string;
  dir?: "ltr" | "rtl" | "auto";
  lang?: string;
  children: ReactNode;
}>) {
  return (
    <p className={styles.prose} dir={dir} lang={lang} {...rest}>
      {children}
    </p>
  );
}

/** A short code shown large and spaced out so it can be read aloud or typed: an event's join code. */
export function CodeText({
  dir,
  children,
}: Readonly<{ dir?: "ltr" | "rtl"; children: ReactNode }>) {
  return (
    <p className={styles.code} dir={dir}>
      {children}
    </p>
  );
}

/**
 * One line that is cut with dots when it does not fit: a long name in a row, a file's name. Hiding what overflows a tight
 * line also cuts the two dots under a last «ي», which turns it into «ى», another letter; the room this line keeps above
 * and below saves them. Use it, or its class, wherever a line is shortened. The whole text stays there for a screen
 * reader and as the tooltip.
 */
export function ShortLine({ children }: Readonly<{ children: string }>) {
  return (
    <bdi className={styles.shortLine} title={children}>
      {children}
    </bdi>
  );
}
