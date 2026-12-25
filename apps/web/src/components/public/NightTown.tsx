"use client";

import type { CSSProperties } from "react";
import styles from "#src/components/public/landing.module.css";
import { useOpening } from "#src/components/public/use-opening.ts";
import { WEB_ART } from "#src/lib/art-names.ts";
import { SITE_PICTURES } from "#src/lib/site-pictures.ts";

/**
 * Where the lanterns that light up hang in each picture of the town, in percent from its left and top, the nearest first.
 * The others are lit in the painting of the night.
 */
const LANTERNS = {
  wide: [
    [29.6, 82.4],
    [79.3, 82.6],
    [36.2, 72.6],
    [70, 74.7],
    [40.2, 69],
    [62.4, 69.7],
    [51.6, 64.3],
  ],
  tall: [
    [88, 55.5],
    [21.8, 31.7],
    [50.8, 16.1],
  ],
} as const;

/** An upright phone or tablet gets the town whose road goes on downwards (`landing.module.css` asks the same). */
const UPRIGHT = "(max-width: 33.99rem), (max-width: 52.99rem) and (orientation: portrait)";

function Lanterns({ view }: Readonly<{ view: keyof typeof LANTERNS }>) {
  return LANTERNS[view].map(([left, top], at) => (
    <span
      key={left}
      className={styles.lantern}
      data-view={view}
      style={{ left: `${left}%`, top: `${top}%`, "--at": at } as CSSProperties}
    />
  ));
}

/**
 * The lantern town behind Questify's first words (console-public (c)). Once per visit its day turns into night, and the
 * lanterns light one after another up to the gate; with reduced motion it is night from the start.
 */
export function NightTown() {
  const { phase, open } = useOpening("town");
  return (
    <div className={styles.town} data-phase={phase} aria-hidden="true">
      <div className={styles.view}>
        <picture>
          <source media={UPRIGHT} srcSet={SITE_PICTURES["town-tall-night"]} />
          <img
            ref={(image) => {
              if (image?.complete === true) open();
            }}
            src={SITE_PICTURES["town-night"]}
            srcSet={`${SITE_PICTURES["town-night"]} 1600w, ${WEB_ART["town-night"]} 2400w`}
            sizes="108vw"
            alt=""
            fetchPriority="high"
            onLoad={open}
          />
        </picture>
        {phase === "seen" ? null : (
          <picture className={styles.day}>
            <source media={UPRIGHT} srcSet={SITE_PICTURES["town-tall"]} />
            <img src={SITE_PICTURES["town-day"]} alt="" fetchPriority="high" />
          </picture>
        )}
        <Lanterns view="wide" />
        <Lanterns view="tall" />
      </div>
    </div>
  );
}
