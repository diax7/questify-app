"use client";

import type { Language } from "@questify/shared";
import { useState, type CSSProperties, type RefObject } from "react";
import { FootLine, WholeText, sized } from "#src/components/VenueStage.tsx";
import { useTurns, useUpright } from "#src/components/venue-hooks.ts";
import type { ScreenSponsor } from "#src/lib/big-screen.ts";
import type { Translate } from "#src/lib/language.ts";
import { textFor } from "#src/lib/quests.ts";
import { sponsorLine, sponsorPages } from "#src/lib/screen-sponsors.ts";
import { TURN_PART_MS } from "#src/lib/screen-show.ts";
import styles from "#src/components/scenes.module.css";

/**
 * A sponsor on its cream plate: the logo, or the name where there is none or it does not load. The logo keeps the signed
 * link it first loaded with; one that failed is tried again with the link a later answer brings.
 */
function Plate({ sponsor, language }: Readonly<{ sponsor: ScreenSponsor; language: Language }>) {
  const [link, setLink] = useState(sponsor.logo);
  const [failed, setFailed] = useState<string | null>(null);
  const name = textFor(sponsor.name, language);
  const broken = link === null || link === failed;
  if (broken && sponsor.logo !== null && sponsor.logo !== link) {
    setLink(sponsor.logo);
  }
  return (
    <div className={styles.sponsor}>
      {broken ? (
        <p className={styles.sponsorName} style={sized(name)} dir="auto">
          {name}
        </p>
      ) : (
        <img
          className={styles.logo}
          src={link}
          alt={name}
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => setFailed(link)}
        />
      )}
    </div>
  );
}

/**
 * The sponsors scene (ADR-855): the event's sponsors on cream plates in the order of their tiers, the higher tier the
 * larger. More than one screen holds come one page after another, and the next turn goes on where this one stopped.
 */
export function SponsorsScene({
  sponsors,
  memory,
  language,
}: Readonly<{
  sponsors: readonly ScreenSponsor[];
  memory: RefObject<number>;
  language: Language;
}>) {
  const pages = sponsorPages(sponsors, useUpright());
  const step = useTurns(memory, TURN_PART_MS);
  const at = pages.length === 0 ? 0 : step % pages.length;
  return (
    <div key={at} className={styles.sponsors}>
      {(pages[at] ?? []).map((row) => (
        <div
          key={row.key}
          className={styles.sponsorRow}
          style={{ "--weight": row.weight, "--count": row.sponsors.length } as CSSProperties}
        >
          {row.sponsors.map((one, index) => (
            <Plate
              // A link is signed anew in every answer; another logo in this place is another plate.
              key={`${row.key}:${index}:${one.logo?.split("?")[0]}`}
              sponsor={one}
              language={language}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

/**
 * The slim line at the foot of the goal, the poll and the photos: who presents the event, in words, which stay sharp from
 * the last row and never depend on a link that ran out. `turn` moves it on when there are more than one line holds.
 */
export function SponsorLine({
  sponsors,
  turn,
  language,
  t,
}: Readonly<{
  sponsors: readonly ScreenSponsor[];
  turn: number;
  language: Language;
  t: Translate;
}>) {
  const names = sponsors.map((one) => textFor(one.name, language)).filter((name) => name !== "");
  const line = sponsorLine(names, turn, useUpright());
  return line === "" ? null : (
    <FootLine by={t("venue.sponsors")}>
      <WholeText text={line} sentence />
    </FootLine>
  );
}
