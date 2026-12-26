import { useEffect, useRef } from "react";
import type { View } from "react-native";
import { lookAt } from "#src/platform/look-at.ts";

/**
 * The name on a ticket that took the place of its prize. The button that was pressed is gone with the prize, so a
 * keyboard and a screen reader go on at the name, once the ticket lies there.
 */
export function useTurn(turned: boolean, landed: boolean) {
  const name = useRef<View>(null);
  const goes = turned && landed;
  useEffect(() => {
    if (goes) lookAt(name.current);
  }, [goes]);
  return name;
}
