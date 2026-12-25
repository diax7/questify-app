"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import styles from "#src/components/public/invitation.module.css";

/** The top bar covers this much of the window. */
const BAR = "-68px";

/**
 * The event's one main action. On a phone it stands at the window's bottom edge while its own place is out of sight; it
 * is the same button there, so the focus stays on it.
 */
export function JoinPlace({ children }: Readonly<{ children: ReactNode }>) {
  const place = useRef<HTMLDivElement>(null);
  const [away, setAway] = useState(false);
  useEffect(() => {
    if (place.current === null) return undefined;
    const watcher = new IntersectionObserver(
      ([entry]) => setAway(entry?.isIntersecting === false),
      { rootMargin: `${BAR} 0px 0px` },
    );
    watcher.observe(place.current);
    return () => watcher.disconnect();
  }, []);
  return (
    <div ref={place} className={styles.joinPlace}>
      <div className={styles.join} data-away={away}>
        {children}
      </div>
    </div>
  );
}
