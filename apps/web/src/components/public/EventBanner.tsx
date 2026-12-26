"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import styles from "#src/components/public/invitation.module.css";
import { useOpening } from "#src/components/public/use-opening.ts";
import { WEB_ART } from "#src/lib/art-names.ts";
import type { Banner } from "#src/lib/banners.ts";

const PATTERN = { "--pattern": `url(${WEB_ART["pattern-star"]})` } as CSSProperties;

/**
 * The event's picture behind an invitation's two leaves, which open once, as soon as the picture is there; the light
 * comes on in it while they do.
 */
export function EventBanner({
  eventId,
  picture,
  cover,
  children,
}: Readonly<{
  eventId: string;
  /** The picture its organizer uploaded, when there is one. */
  picture: Banner | null;
  /** The drawn one, for an event without a picture and for one that cannot be had. */
  cover: string;
  /** What stands on the picture: whether the event is on. */
  children?: ReactNode;
}>) {
  const [shown, setShown] = useState<Banner | Readonly<{ src: string }>>(picture ?? { src: cover });
  const { phase, open } = useOpening(eventId);
  const lost = () => (shown.src === cover ? open() : setShown({ src: cover }));
  return (
    <div className={styles.banner} data-phase={phase}>
      <img
        // One that arrived or failed before the page could listen is found when the page takes over.
        ref={(image) => {
          if (image?.complete === true) (image.naturalWidth === 0 ? lost : open)();
        }}
        className={styles.bannerPicture}
        {...shown}
        sizes="100vw"
        alt=""
        fetchPriority="high"
        onLoad={open}
        onError={lost}
      />
      {phase === "seen" ? null : (
        <>
          <span className={styles.dusk} aria-hidden="true" />
          <span className={styles.leaves} style={PATTERN} aria-hidden="true">
            <span className={styles.leaf} />
            <span className={styles.leaf} />
            <img className={styles.seal} src={WEB_ART.mark} alt="" width={72} height={72} />
          </span>
        </>
      )}
      {children}
    </div>
  );
}
