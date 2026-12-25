"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { WEB_ART } from "#src/lib/art-names.ts";
import styles from "#src/components/venue.module.css";

/**
 * How the town stands behind a screen: `dim` under numbers and lists, `rising` while the winners arrive, `lit` from the
 * first winner on, and `open` for the quiet scene, which shows its gate, its lanterns and its road under the words.
 */
export const TOWN_LOOKS = {
  dim: styles.dim,
  rising: styles.rising,
  lit: styles.lit,
  open: styles.open,
} as const;

export type TownLook = keyof typeof TOWN_LOOKS;

/** How long after the picture could not be loaded it is asked for again: a screen stands there the whole day. */
const TOWN_RETRY_MS = 5000;

/** Counts up some seconds after each time the picture failed, also when that was before this page was awake. */
function useAgain(): Readonly<{
  turn: number;
  picture: (img: HTMLImageElement | null) => void;
  onError: () => void;
}> {
  const [turn, setTurn] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const onError = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setTurn((before) => before + 1), TOWN_RETRY_MS);
  }, []);
  const picture = useCallback(
    (img: HTMLImageElement | null) => {
      if (img?.complete === true && img.naturalWidth === 0) {
        onError();
      }
    },
    [onError],
  );
  useEffect(() => () => clearTimeout(timer.current), []);
  return { turn, picture, onError };
}

/**
 * The town at night behind everything, under the veil that keeps the words readable. It is never mirrored. The quiet
 * scene has the wide picture on an upright screen too: there the gate stands under the words instead of behind them.
 */
export function TownBackdrop({ look }: Readonly<{ look: TownLook }>) {
  const { turn, picture, onError } = useAgain();
  return (
    <div className={styles.backdrop}>
      <picture key={turn} className={styles.town}>
        {look === "open" ? null : (
          <source media="(orientation: portrait)" srcSet={WEB_ART["town-tall-night"]} />
        )}
        <img
          ref={picture}
          src={WEB_ART["town-night"]}
          alt=""
          className={styles.townPicture}
          draggable={false}
          fetchPriority="low"
          onError={onError}
        />
      </picture>
      <div className={styles.veil} />
    </div>
  );
}
