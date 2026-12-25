"use client";

import styles from "#src/components/event/event.module.css";
import { PlaceLink } from "#src/ui/address.tsx";

/**
 * The way to what a feature holds, named by it and standing under the feature's name: a press of its own, so nobody who
 * misses the switch leaves the page.
 */
export function FeaturePlace({ href, children }: Readonly<{ href: string; children: string }>) {
  return (
    <PlaceLink className={styles.place} href={href}>
      {children}
    </PlaceLink>
  );
}
