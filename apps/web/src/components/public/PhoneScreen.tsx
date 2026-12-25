"use client";

import { useState } from "react";
import styles from "#src/components/public/landing.module.css";
import { ArtImage } from "#src/ui/ArtImage.tsx";

/**
 * One of the app's own screens, in a phone. The phone comes in once its picture can be painted, so nobody sees an empty
 * one (`landing.module.css`).
 */
export function PhoneScreen({ src }: Readonly<{ src: string }>) {
  const [ready, setReady] = useState(false);
  const show = () => setReady(true);
  return (
    <ArtImage
      className={styles.screen}
      src={src}
      width={585}
      height={732}
      loading="lazy"
      decoding="async"
      data-ready={ready}
      onArrived={(image) => {
        if (!ready) void image.decode().then(show, show);
      }}
    />
  );
}
