import { useCallback, useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";
import { keyValueStore } from "#src/api/app-session.ts";
import { notePlace, usePlaceMemory } from "#src/climb/place-memory.ts";
import { useI18n } from "#src/i18n/provider.tsx";

/**
 * Where a player comes up from: the place this phone last showed them in the event's ranking. The one they see now is
 * noted once they stand on it, so the next visit begins there, and one that changes before their eyes is said aloud.
 * `place` is undefined where there is none, or where another list is shown.
 */
export function useShownPlace(
  eventId: string,
  place: number | undefined,
): Readonly<{ from: number | undefined; onArrived: () => void }> {
  const { t } = useI18n();
  const shown = usePlaceMemory(eventId)?.shown;
  const [from] = useState(shown);
  const [arrived, setArrived] = useState(false);
  useEffect(() => {
    if (!arrived || place === undefined || place === shown) return;
    if (shown !== undefined)
      AccessibilityInfo.announceForAccessibility(`${t("board.position")}: ${place}`);
    void notePlace(keyValueStore, eventId, { shown: place });
  }, [arrived, place, shown, eventId, t]);
  return { from, onArrived: useCallback(() => setArrived(true), []) };
}
