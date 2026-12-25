"use client";

import { isTimeZone } from "@questify/shared";
import { useEffect, useMemo, useState } from "react";
import { COMMON_ZONES } from "#src/lib/events.ts";

/**
 * The region's common zones first, then every zone this browser knows, and the event's own even if unknown here. The
 * full list arrives after mounting: the server's zone data may differ from the browser's, and the first render must
 * match on both.
 */
export function useZones(current: string): readonly string[] {
  const [known, setKnown] = useState<readonly string[]>([]);
  useEffect(() => {
    setKnown(
      Intl.supportedValuesOf("timeZone").filter(
        (zone) => isTimeZone(zone) && !(COMMON_ZONES as readonly string[]).includes(zone),
      ),
    );
  }, []);
  return useMemo(() => {
    const zones: readonly string[] = [...COMMON_ZONES, ...known];
    return zones.includes(current) ? zones : [current, ...zones];
  }, [current, known]);
}
