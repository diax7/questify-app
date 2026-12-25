"use client";

import { useState, type CSSProperties } from "react";
import { playerLook, type PlayerLook, type Worn } from "#src/lib/player-look.ts";
import { Icon } from "#src/ui/Icon.tsx";
import styles from "#src/ui/media.module.css";

const withOne = (before: readonly string[], src: string) =>
  before.includes(src) ? before : [...before, src];

/** Which pictures have come and which could not be loaded, and what one of them needs so that this is found out. */
function useLoading() {
  const [came, setCame] = useState<readonly string[]>([]);
  const [lost, setLost] = useState<readonly string[]>([]);
  const lose = (src: string) => setLost((before) => withOne(before, src));
  const come = (src: string) => setCame((before) => withOne(before, src));
  const watched = (src: string) => ({
    src,
    draggable: false,
    // One that came or failed before the page could listen is found when the page takes over.
    ref: (image: HTMLImageElement | null) => {
      if (image?.complete === true) (image.naturalWidth === 0 ? lose : come)(src);
    },
    onLoad: () => come(src),
    onError: () => lose(src),
  });
  return { came, lost, watched };
}

/** What stands in the round. A character without a frame can stand on the page's own ground instead (`free`). */
function Figure({
  look: { figure, letter, ring },
  free,
  watched,
}: Readonly<{
  look: PlayerLook;
  free: boolean;
  watched: ReturnType<typeof useLoading>["watched"];
}>) {
  if (figure === null) {
    return <span className={styles.round}>{letter ?? <Icon name="user" />}</span>;
  }
  const { src, stand } = figure;
  if (stand === null) {
    return <img {...watched(src)} alt="" className={`${styles.round} ${styles.photo}`} />;
  }
  const style = { "--tall": stand.tall, "--drop": stand.drop } as CSSProperties;
  return free && ring === null ? (
    <img {...watched(src)} alt="" className={styles.free} style={style} />
  ) : (
    <span className={styles.round}>
      <img {...watched(src)} alt="" className={styles.character} style={style} />
    </span>
  );
}

/**
 * A player's picture, drawn as in the app (`Avatar` there): the character they wear in its round, inside its frame when
 * they wear one, or a picture of their own. One that this version does not know, or that cannot be loaded, leaves the
 * first letter of the username, and the outline of a person where there is no name, so the round is never empty.
 * Decorative: the row around it names the player.
 */
export function Avatar({
  size = 40,
  free = false,
  ...worn
}: Worn &
  Readonly<{
    /** Its width and height: pixels, or a length of the page around it. */
    size?: number | string;
    /** A character without a frame stands on the page's own ground, as large as its place, with no round behind it. */
    free?: boolean;
  }>) {
  const { came, lost, watched } = useLoading();
  const look = playerLook(worn, lost);
  // The frame waits for whom it holds: an empty one would be there for a moment first.
  const waits = look.figure !== null && !came.includes(look.figure.src);
  const style = { "--size": typeof size === "number" ? `${size}px` : size } as CSSProperties;
  return (
    <span
      className={styles.avatar}
      data-framed={look.ring === null ? undefined : ""}
      style={style}
      aria-hidden="true"
    >
      <Figure look={look} free={free} watched={watched} />
      {look.ring === null ? null : (
        <img
          {...watched(look.ring)}
          alt=""
          className={styles.ring}
          data-waits={waits || undefined}
        />
      )}
    </span>
  );
}
