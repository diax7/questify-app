import { usePathname } from "expo-router";
import { useEffect, useRef, type RefObject } from "react";

/**
 * Whether operator mode was just opened at its Home, which then goes on to the last station once. A page opened in its
 * own right, such as the request behind a notification, stays: also the way back from it ends at Home.
 */
export function useEntering(eventId: string): RefObject<boolean> {
  const path = usePathname();
  const entering = useRef(true);
  useEffect(() => {
    // The first drawing may still name the page before, so only another page of this event says something.
    if (path.startsWith(`/operator/${eventId}/`)) entering.current = false;
  }, [path, eventId]);
  return entering;
}
