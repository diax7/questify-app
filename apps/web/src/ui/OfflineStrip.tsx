"use client";

import type { Language } from "@questify/shared";
import { translatorFor } from "#src/lib/language.ts";
import { useOnline } from "#src/lib/use-online.ts";
import { LookAgain } from "#src/ui/Icon.tsx";
import styles from "#src/ui/shell.module.css";

/**
 * "No connection" under the top bar of every page while the browser has no network. What was read last stays on the
 * page, and a save bar holds its Save back until the network returns.
 */
export function OfflineStrip({ language }: Readonly<{ language: Language }>) {
  return useOnline() ? null : (
    <p className={styles.offline} role="status">
      <LookAgain />
      {translatorFor(language)("state.offline")}
    </p>
  );
}
