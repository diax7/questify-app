"use client";

import { useLayoutEffect, useSyncExternalStore, type ReactNode } from "react";
import { Button } from "#src/ui/Button.tsx";
import { Icon, type IconName } from "#src/ui/Icon.tsx";
import { useReadOnly } from "#src/ui/ReadOnly.tsx";
import styles from "#src/ui/surface.module.css";

/** How many empty pages show their own main action: one, or none. The header's place is then theirs. */
let standing = 0;
const hearers = new Set<() => void>();

const stand = (by: 1 | -1): void => {
  standing += by;
  for (const hear of hearers) hear();
};

const listen = (hear: () => void) => {
  hearers.add(hear);
  return () => {
    hearers.delete(hear);
  };
};

/**
 * A page's main action, on a phone at the bottom edge unless the head is small: `data-primary-action` marks it there, and
 * the shell ends the page above it. Where nothing can be changed only one that `reads` stays, and while the page is empty
 * its button stands there instead (`FirstAction`).
 */
export function MainAction({
  compact,
  reads,
  children,
}: Readonly<{ compact: boolean; reads: boolean; children: ReactNode }>) {
  const empty = useSyncExternalStore(
    listen,
    () => standing > 0,
    () => false,
  );
  const readOnly = useReadOnly();
  return empty || (readOnly && !reads) ? null : (
    <div className={styles.primaryAction} data-primary-action={compact ? undefined : ""}>
      {children}
    </div>
  );
}

/**
 * The page's main action while there is nothing on the page yet: it stands under the picture that says so, and the header
 * has none meanwhile, so a page never shows the same button twice. Nothing where nothing can be added.
 */
export function FirstAction({
  icon = "plus",
  onClick,
  children,
}: Readonly<{ icon?: IconName; onClick: (() => void) | undefined; children: string }>) {
  const offered = !useReadOnly() && onClick !== undefined;
  useLayoutEffect(() => {
    if (!offered) {
      return undefined;
    }
    stand(1);
    return () => stand(-1);
  }, [offered]);
  return offered ? (
    <Button variant="primary" onClick={onClick}>
      <Icon name={icon} />
      {children}
    </Button>
  ) : null;
}
