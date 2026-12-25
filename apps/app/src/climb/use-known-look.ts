import { DEFAULT_COMPOSED_LAYOUT } from "@questify/shared";
import { useEffect, useState } from "react";
import { useEvent } from "#src/event/EventContext.tsx";

/** So long the players wait for the event's own look; after that they take their places in Questify's. */
const PATIENCE_MS = 1_500;

/**
 * Whether the page knows how the event wants its ranking drawn. The event's settings are read beside the ranking and may
 * come after it: without a little patience everybody would stand on the steps first, and then three of them before the
 * gate. `waits`: there is somebody to show.
 */
export function useKnownLook(waits: boolean): boolean {
  const known = useEvent().layout !== DEFAULT_COMPOSED_LAYOUT;
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (known || !waits) return undefined;
    const timer = setTimeout(() => setLate(true), PATIENCE_MS);
    return () => clearTimeout(timer);
  }, [known, waits]);
  return known || late;
}
