import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "#src/api/app-session.ts";
import { stationAfter, type PickedStation } from "#src/operator/kept-shift.ts";
import { fetchStations, type Station } from "#src/operator/operator-api.ts";
import { useRead, type Read } from "#src/questify/use-read.ts";

type Picker = Readonly<{
  station: PickedStation | null;
  pickStation: (station: PickedStation | null) => void;
  removed: () => void;
}>;

export type Stations = Read<readonly Station[]> &
  Readonly<{
    /** How far the server's clock is ahead of this phone's; a station's hours are told by it. */
    aheadMs: number;
    /** Reads the numbers again without a sign of it. */
    refresh: () => void;
    /** One more by this operator, counted on the phone until the server is asked again. */
    counted: (questId: string) => void;
  }>;

/** What the phone has counted since a list was read; a newer list knows it all. */
type Since = Readonly<{ list: readonly Station[] | null; more: Readonly<Record<string, number>> }>;

const withMore = (list: readonly Station[], more: Since["more"]): readonly Station[] =>
  list.map((item) => {
    const extra = more[item.questId] ?? 0;
    return extra === 0
      ? item
      : { ...item, doneToday: item.doneToday + extra, doneTotal: item.doneTotal + extra };
  });

/** The stations this operator may stand at (FR-921), read once for Home, the scanner and the list between them. */
export function useStations(eventId: string, canScan: boolean, picker: Picker): Stations {
  const { station, pickStation, removed } = picker;
  const [again, setAgain] = useState(0);
  const read = useRead(async () => {
    if (!canScan) return { canScan, list: [], aheadMs: 0 };
    const answer = await fetchStations(api.session, eventId);
    if (answer.kind === "refused" && answer.code === "not_operator") removed();
    if (answer.kind !== "stations") return null;
    return { canScan, list: answer.stations, aheadMs: answer.aheadMs };
  }, [eventId, canScan, again]);
  const [since, setSince] = useState<Since>({ list: null, more: {} });
  // An empty list read before the abilities were known says nothing about the stations.
  const data = read.data?.canScan === canScan ? read.data.list : null;

  const counted = useCallback(
    (questId: string) =>
      setSince(({ list, more }) => {
        const kept = list === data ? more : {};
        return { list: data, more: { ...kept, [questId]: (kept[questId] ?? 0) + 1 } };
      }),
    [data],
  );
  /** The station this operator stood at is gone: where to stand next is theirs to say, also when only one is left. */
  const gone = useRef(false);
  useEffect(() => {
    if (data === null || !canScan) return;
    const next = stationAfter(data, station);
    if (station !== null) gone.current = next === null;
    else if (gone.current) return;
    if (next !== station) pickStation(next);
  }, [canScan, data, pickStation, station]);

  const refresh = useCallback(() => setAgain((count) => count + 1), []);
  return {
    ...read,
    data: data === null || since.list !== data ? data : withMore(data, since.more),
    aheadMs: read.data?.aheadMs ?? 0,
    refresh,
    counted,
  };
}
