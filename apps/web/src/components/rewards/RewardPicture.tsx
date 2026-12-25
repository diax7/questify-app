"use client";

import { useState } from "react";
import { useTeamImageSrc } from "#src/components/ImageField.tsx";
import styles from "#src/components/rewards/rewards.module.css";
import { rewardArt } from "#src/lib/art-meaning.ts";
import { WEB_ART } from "#src/lib/art-names.ts";
import type { RewardView } from "#src/lib/rewards.ts";

/**
 * A reward as players see it: its own photo, or the picture the app draws for its name and kind. Both stand on pale paper,
 * which is all there is to see until a photo has come. Its name always stands beside it.
 */
export function RewardPicture({
  reward,
  size,
}: Readonly<{
  reward: Pick<RewardView, "name" | "kind" | "section" | "image">;
  /** Its side in pixels. */
  size: number;
}>) {
  const src = useTeamImageSrc(reward.image);
  const [failed, setFailed] = useState<string | null>(null);
  const drawn = Math.round(size * 0.78);
  return (
    <span className={styles.paper} data-photo="" style={{ inlineSize: size, blockSize: size }}>
      {src === null || src === failed ? (
        <img src={WEB_ART[rewardArt(reward)]} alt="" width={drawn} height={drawn} loading="lazy" />
      ) : (
        <img
          className={styles.photo}
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(src)}
        />
      )}
    </span>
  );
}
