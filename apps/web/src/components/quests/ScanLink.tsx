"use client";

import { formatNumber, joinList, type Language } from "@questify/shared";
import styles from "#src/components/quests/quests.module.css";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { KIND_NAMES } from "#src/lib/quest-families.ts";
import type { QuestView } from "#src/lib/quests.ts";
import { PLACE_NAMES, placesOf, signsOf } from "#src/lib/scan-places.ts";
import { Icon } from "#src/ui/Icon.tsx";
import { TextLink } from "#src/ui/Text.tsx";

/** Whether a quest is scanned at all: with a printed code, or somewhere without one. */
export const isScanned = (quest: QuestView): boolean =>
  signsOf(quest) > 0 || placesOf(quest).length > 0;

/** What it says: the kind of a scan quest itself, for any other the code it has beside its kind. */
function useSays(language: Language, quest: QuestView): string {
  const t = useTranslator(language);
  const signs = signsOf(quest);
  if (signs === 0) {
    return joinList(
      placesOf(quest).map((place) => t(PLACE_NAMES[place])),
      language,
    );
  }
  if (quest.type === "scan_qr") {
    return t(KIND_NAMES.scan_qr);
  }
  return signs === 1
    ? t("editors.trail.qr")
    : t("editors.scan.signs", { count: formatNumber(signs, language) });
}

/**
 * Where a quest's code is, and the way there: its sign on the page of codes, or its line there when it has none to print
 * and is scanned at a station, at a kiosk or by an operator. Whoever does not get to see the codes reads it as words.
 */
export function ScanLink({
  language,
  quest,
  href,
}: Readonly<{ language: Language; quest: QuestView; href: string | undefined }>) {
  const says = useSays(language, quest);
  if (href === undefined) return says;
  return (
    <TextLink className={styles.scan} href={href}>
      <Icon name="scan" />
      {says}
    </TextLink>
  );
}
