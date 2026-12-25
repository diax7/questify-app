"use client";

import { useState } from "react";
import { useTeamImageSrc } from "#src/components/ImageField.tsx";
import styles from "#src/components/sponsors/sponsors.module.css";

/**
 * A sponsor's logo on its plate, wide enough for words, as the app and the big screen show it. While there is none the
 * place of the logo is seen to be empty, and holds the first letter of the name as the app does. The name always stands
 * beside it.
 */
export function SponsorMark({
  name,
  logo,
  size,
}: Readonly<{
  name: string;
  logo: string | null | undefined;
  /** `large` in a form about it, `sign` in the round sign of its place on a map; a row needs none. */
  size?: "large" | "sign";
}>) {
  const src = useTeamImageSrc(logo);
  const [failed, setFailed] = useState<string | null>(null);
  const there = src !== null && src !== failed;
  return (
    <span className={styles.plate} data-size={size} data-empty={there ? undefined : ""}>
      {there ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          referrerPolicy="no-referrer"
          onError={() => setFailed(src)}
        />
      ) : (
        <span aria-hidden="true">{Array.from(name)[0]?.toLocaleUpperCase() ?? ""}</span>
      )}
    </span>
  );
}
