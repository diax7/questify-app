"use client";

import { useCallback, useEffect, useState, type CSSProperties, type RefObject } from "react";
import { Picture } from "#src/components/VenueStage.tsx";
import { useSteps } from "#src/components/venue-hooks.ts";
import { keptPhotos, photoAt, type WallPhoto } from "#src/lib/big-screen.ts";
import type { Translate } from "#src/lib/language.ts";
import { TURN_PART_MS } from "#src/lib/screen-show.ts";
import styles from "#src/components/scenes.module.css";

/** So many links that failed are remembered; more than that and the memory starts again. */
const FAILED_MAX = 200;

/** A photo's place on the wall: its turn, the one before it, or behind them, loading for the next turn. */
type Place = "up" | "last" | "next";
const LOOKS = {
  up: styles.photoUp,
  last: styles.photoLast,
  next: "",
} as const satisfies Record<Place, string>;

/** One photo in its paper edge. The wall shows it once it has loaded, never an empty card or a broken picture. */
function Print({
  photo,
  place,
  alt,
  onFailed,
}: Readonly<{ photo: WallPhoto; place: Place; alt: string; onFailed: (url: string) => void }>) {
  const [shape, setShape] = useState<number | null>(null);
  return (
    <img
      src={photo.url}
      alt={place === "up" ? alt : ""}
      referrerPolicy="no-referrer"
      fetchPriority={place === "next" ? "low" : "high"}
      decoding="sync"
      draggable={false}
      className={`${styles.photo} ${LOOKS[place]} ${shape === null ? "" : styles.loaded}`}
      style={shape === null ? undefined : ({ "--shape": shape } as CSSProperties)}
      onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) =>
        setShape(naturalWidth / Math.max(1, naturalHeight))
      }
      onError={() => onFailed(photo.url)}
    />
  );
}

/**
 * The photo wall scene (T-504b, FR-635): the picked photos in the team's order, one at a time at the full height of the
 * screen. They are read from the media route through their short signed links (a plain `<img>` with no referrer; the CSP's
 * `img-src` names the API's host). No name is drawn (plan section 7, M5). A photo keeps the link it first loaded with
 * while the scene is up, so it never reloads on a newly signed link (T-814); one whose link failed is passed by until an
 * answer brings another link; a photo the latest answer left out (withdrawn, rejected, held) goes at once. The next photo
 * loads behind the one that shows, and the last one stays until the new one has loaded. While none shows, the guide stands
 * there with its camera. `memory` counts the photos shown, so the next turn goes on from there.
 */
export function PhotoScene({
  photos,
  memory,
  t,
}: Readonly<{ photos: readonly WallPhoto[]; memory: RefObject<number>; t: Translate }>) {
  const [shown, setShown] = useState<readonly WallPhoto[]>(photos);
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set());
  const step = useSteps(memory, TURN_PART_MS);
  const [first] = useState(step);
  useEffect(() => {
    setShown((before) => keptPhotos(before, photos, failed));
  }, [photos, failed]);
  const onFailed = useCallback((url: string) => {
    setFailed((before) => new Set([...(before.size < FAILED_MAX ? before : []), url]));
  }, []);
  const up = photoAt(shown, failed, step);
  const last = photoAt(shown, failed, Math.max(first, step - 1));
  const next = photoAt(shown, failed, step + 1);
  const placeOf = (index: number): Place =>
    index === up ? "up" : index === last ? "last" : "next";
  return (
    <div className={styles.wall}>
      <Picture name="guide-photo" className={styles.blank} />
      {shown.map((photo, index) =>
        index !== up && index !== last && index !== next ? null : (
          <Print
            key={photo.mediaId}
            photo={photo}
            place={placeOf(index)}
            alt={t("screen.photo.alt", { number: String(index + 1) })}
            onFailed={onFailed}
          />
        ),
      )}
    </div>
  );
}
