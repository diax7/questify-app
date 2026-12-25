"use client";

import { IconButton } from "#src/ui/IconControl.tsx";
import { useShellMenu } from "#src/ui/shell-menu.ts";
import styles from "#src/ui/shell.module.css";

/**
 * The menu's search as a button in the top bar, on every window where the menu is a sheet and its search is not in sight.
 * It opens the sheet with the search ready to type in, as Ctrl K does.
 */
export function FindButton({ label }: Readonly<{ label: string }>) {
  const { find } = useShellMenu();
  return (
    <span className={styles.find}>
      <IconButton icon="search" label={label} onClick={find} />
    </span>
  );
}
