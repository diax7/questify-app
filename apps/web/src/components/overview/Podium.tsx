"use client";

import { formatNumber, type Language } from "@questify/shared";
import type { ReactNode } from "react";
import styles from "#src/components/overview/overview.module.css";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { WEB_ART } from "#src/lib/art-names.ts";
import { handleOf } from "#src/lib/players.ts";
import { named, type Place } from "#src/lib/prizes.ts";
import { Avatar } from "#src/ui/Avatar.tsx";

const MEDALS = { 1: "medal-gold", 2: "medal-silver", 3: "medal-bronze" } as const;
const hasMedal = (rank: number): rank is keyof typeof MEDALS => rank in MEDALS;

/** One of the first three: the picture people know them by, their place, their points and their prize. */
function Winner({
  language,
  place,
  note,
}: Readonly<{ language: Language; place: Place; note: ReactNode }>) {
  const t = useTranslator(language);
  const { rank, player, score, prize } = place;
  return (
    <li className={styles.winner} data-rank={rank}>
      <span className={styles.portrait}>
        <Avatar
          name={player.avatar}
          frame={player.frame}
          username={player.username ?? ""}
          size={72}
        />
        {hasMedal(rank) ? <img src={WEB_ART[MEDALS[rank]]} alt="" width={34} height={34} /> : null}
      </span>
      <span className={styles.who}>
        <span className={styles.place}>
          {t("results.place", { rank: formatNumber(rank, language) })}
        </span>
        <strong>
          <bdi>{handleOf(player.username, language)}</bdi>
        </strong>
      </span>
      <span className={styles.won}>
        <span className={styles.points}>
          {t("results.points", { points: formatNumber(score, language) })}
        </span>
        {prize === null ? null : <bdi className={styles.prize}>{named(prize.name, language)}</bdi>}
        <span className={styles.note}>{note}</span>
      </span>
    </li>
  );
}

/** The first three of an event in their order: beside each other, or one under the other where that is too narrow. */
export function Podium({
  language,
  places,
  note,
}: Readonly<{
  language: Language;
  places: readonly Place[];
  /** A chip under what somebody won: where their prize is, what is open about them. */
  note?: (place: Place) => ReactNode;
}>) {
  return (
    <div className={styles.podium}>
      <ol className={styles.winners}>
        {places.map((place) => (
          <Winner key={place.enrollmentId} language={language} place={place} note={note?.(place)} />
        ))}
      </ol>
    </div>
  );
}
