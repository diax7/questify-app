import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { AppState } from "react-native";
import { api } from "#src/api/app-session.ts";
import { fetchStationToday, type StationToday } from "#src/operator/operator-api.ts";
import { useOperator } from "#src/operator/OperatorContext.tsx";
import { useRead, type Read } from "#src/questify/use-read.ts";

/** How often Home reads its numbers again while someone looks at it. */
const REFRESH_MS = 30_000;

/** Counts up every half minute while this page is looked at: a reason for a read to be made again. */
export function useHalfMinutes(): number {
  const [passed, setPassed] = useState(0);
  useFocusEffect(
    useCallback(() => {
      const timer = setInterval(() => {
        if (AppState.currentState === "active") setPassed((count) => count + 1);
      }, REFRESH_MS);
      return () => clearInterval(timer);
    }, []),
  );
  return passed;
}

/** What everyone has done at the picked station today and in the last hour (FR-928). */
export function useStationToday(passed: number): Read<StationToday> {
  const { eventId, removed, station } = useOperator();
  const questId = station?.questId;
  const read = useRead(async () => {
    if (questId === undefined) return { questId, counts: null };
    const answer = await fetchStationToday(api.session, eventId, questId);
    if (answer.kind === "removed") removed();
    return answer.kind === "counts" ? { questId, counts: answer.counts } : null;
  }, [eventId, questId, passed]);
  // The numbers of the station before say nothing about this one.
  const data = read.data?.questId === questId ? (read.data?.counts ?? null) : null;
  return { ...read, data };
}
