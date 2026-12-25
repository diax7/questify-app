"use client";

import type { Language, SponsorTagKind } from "@questify/shared";
import styles from "#src/components/rewards/rewards.module.css";
import { useSponsorWords } from "#src/components/SponsorBadge.tsx";

/** Who presents what a row of the shop is about: a line under its name. */
export function PresentedBy({
  language,
  kind,
  targetId,
}: Readonly<{ language: Language; kind: SponsorTagKind; targetId: string }>) {
  const words = useSponsorWords(language, kind, targetId);
  return words === null ? null : <span className={styles.sponsor}>{words}</span>;
}
