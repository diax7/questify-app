"use client";

import type { TeamMap } from "@questify/shared";
import {
  useState,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { useTeamImageSrc } from "#src/components/ImageField.tsx";
import styles from "#src/components/maps/maps.module.css";
import { WEB_ART } from "#src/lib/art-names.ts";
import { onMap, partOf, type Spot } from "#src/lib/map-board.ts";
import { ArtImage } from "#src/ui/ArtImage.tsx";

/** The shape of the plain paper a map without a picture lies on, the same on the player's phone. */
const PLAIN = { width: 4, height: 3 } as const;

/** How much wider than high a map is. */
export const ratioOf = ({ image }: Pick<TeamMap, "image">): number => {
  const { width, height } = image ?? PLAIN;
  return width / height;
};

/** The place of the map under the mouse. */
function spotUnder(event: MouseEvent<HTMLElement>): Spot {
  const box = event.currentTarget.getBoundingClientRect();
  return onMap(partOf({ x: event.clientX - box.left, y: event.clientY - box.top }, box));
}

/** Where something stands on the sheet, in hundredths, as its style says it. */
export const standsAt = ({ x, y }: Spot): CSSProperties =>
  ({ "--x": x / 10, "--y": y / 10 }) as CSSProperties;

/**
 * The paper of a map with the organizer's picture on it, or plain while it has none. A press on it names a place; that is
 * for a pointer alone, so it is out of the keyboard's way. A map is a plan: left stays left in Arabic.
 */
export function MapSheet({
  map,
  label,
  sheet,
  press,
  over,
  children,
}: Readonly<{
  map: Pick<TeamMap, "image">;
  /** The map's name, for whoever does not see it. */
  label: string;
  /** The box the places are measured in. */
  sheet: RefObject<HTMLDivElement | null>;
  /** Left out where nothing can be put on it. */
  press: ((at: Spot) => void) | undefined;
  /** The mouse passes over a place, with nothing pressed. */
  over?: ((at: Spot) => void) | undefined;
  children: ReactNode;
}>) {
  const src = useTeamImageSrc(map.image?.id);
  const [lost, setLost] = useState<string | null>(null);
  return (
    <div className={styles.frame} style={{ "--ratio": ratioOf(map) } as CSSProperties}>
      <div
        ref={sheet}
        className={styles.sheet}
        role="group"
        aria-label={label}
        dir="ltr"
        onPointerMove={(event) => {
          if (over !== undefined && event.pointerType === "mouse" && event.buttons === 0) {
            over(spotUnder(event));
          }
        }}
      >
        {src === null || src === lost ? (
          <ArtImage className={styles.plain} src={WEB_ART["paper-plan"]} draggable={false} />
        ) : (
          <img
            className={styles.picture}
            src={src}
            alt=""
            draggable={false}
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setLost(src)}
          />
        )}
        {press === undefined ? null : (
          <button
            type="button"
            className={styles.ground}
            tabIndex={-1}
            aria-hidden="true"
            onClick={(event) => press(spotUnder(event))}
          />
        )}
        {children}
      </div>
    </div>
  );
}
