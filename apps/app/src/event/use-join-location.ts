import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { keyValueStore } from "#src/api/app-session.ts";
import { useEvent } from "#src/event/EventContext.tsx";
import type { Home } from "#src/event/home-api.ts";
import { EXPLAINED_KEY, explainAfterJoin } from "#src/event/location.ts";
import { useLocationReader } from "#src/event/LocationEntry.tsx";

/**
 * The location explanation right after joining (ADR-208): only when Home was opened from a join (`joined=1`, never at
 * launch), the switch on, an in-person event with a venue pin, the player not asked yet, and once per install.
 * Continue always opens the system prompt.
 */
export function useJoinLocation(home: Home | undefined) {
  const { joined } = useLocalSearchParams<{ joined?: string }>();
  const { locationOn } = useEvent();
  const reader = useLocationReader();
  const [shown, setShown] = useState(false);
  const locationPrompt = home?.event.locationPrompt === true;
  const may = joined === "1" && locationOn && locationPrompt;
  useEffect(() => {
    if (!may || reader === undefined || reader === null) return undefined;
    let here = true;
    void (async () => {
      const explained = (await keyValueStore.getItem(EXPLAINED_KEY).catch(() => null)) !== null;
      const permission = await reader.permission().catch(() => null);
      if (
        here &&
        explainAfterJoin({ locationOn: true, locationPrompt: true, explained, permission })
      )
        setShown(true);
    })();
    return () => {
      here = false;
    };
  }, [may, reader]);
  const proceed = () => {
    setShown(false);
    void keyValueStore.setItem(EXPLAINED_KEY, "1").catch(() => undefined);
    void reader?.ask().catch(() => undefined);
  };
  return { shown, proceed };
}
