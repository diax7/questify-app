"use client";

import { useState } from "react";
import styles from "#src/components/event/cover.module.css";
import { WEB_ART } from "#src/lib/art-names.ts";
import { teamBanner } from "#src/lib/banners.ts";
import { coverArt } from "#src/lib/covers.ts";

type Loading = Readonly<{
  /** In a list: read only when it comes near the screen. */
  lazy?: boolean;
}>;

/** One picture of the two. When it cannot be had, also when that was before the page listened, it lets what is under it show. */
function Picture({
  lazy = false,
  ...picture
}: Loading & Readonly<{ src: string; srcSet?: string }>) {
  const [lost, setLost] = useState(false);
  return lost ? null : (
    <img
      ref={(image) => {
        if (image?.complete === true && image.naturalWidth === 0) {
          setLost(true);
        }
      }}
      {...picture}
      sizes={lazy ? "(max-width: 45rem) 100vw, 30rem" : "100vw"}
      alt=""
      width={1200}
      height={675}
      referrerPolicy="no-referrer"
      loading={lazy ? "lazy" : "eager"}
      decoding="async"
      onError={() => setLost(true)}
    />
  );
}

/**
 * An event's cover: one of the six drawn ones, the same that its players see (`coverArt`), and over it the picture its
 * organizer uploaded. The drawn one stays underneath, so a slow or a lost picture never leaves an empty field. The
 * event's name always stands on it or beside it, so a screen reader hears nothing here.
 */
export function EventCover({
  organizerId,
  eventId,
  name,
  banner,
  lazy = false,
}: Loading &
  Readonly<{
    organizerId: string;
    eventId: string;
    /** Its name in both languages, which chooses the drawn one. */
    name: Parameters<typeof coverArt>[0]["name"];
    /** The picture its organizer uploaded for it, when there is one. */
    banner: string | null | undefined;
  }>) {
  return (
    <span className={styles.cover} data-cover="">
      <Picture src={WEB_ART[coverArt({ id: eventId, name })]} lazy={lazy} />
      {banner == null ? null : (
        <Picture key={banner} {...teamBanner(organizerId, eventId, banner)} lazy={lazy} />
      )}
    </span>
  );
}
