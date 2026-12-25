import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { DEFAULT_TERMS, type EventTerms } from "@questify/shared";
import { api, keyValueStore } from "#src/api/app-session.ts";
import { loadEventConfig } from "#src/config/remote.ts";
import { TermsScope } from "#src/i18n/provider.tsx";
import type { Waiting } from "#src/operator/inbox.ts";
import type { PickedStation } from "#src/operator/kept-shift.ts";
import { createKeys, type Keys } from "#src/operator/keys.ts";
import type { OperatorEvent } from "#src/operator/operator-api.ts";
import type { DoorSession } from "#src/operator/session-door.ts";
import { NOTHING_SEEN, type ScanMemory } from "#src/operator/station-flow.ts";
import type { ScannedPlayer } from "#src/operator/station.ts";
import { useEntering } from "#src/operator/use-entering.ts";
import { useShift } from "#src/operator/use-shift.ts";
import { useStations, type Stations } from "#src/operator/use-stations.ts";
import { useWaiting } from "#src/operator/use-waiting.ts";

export type { PickedStation } from "#src/operator/kept-shift.ts";

type OperatorValue = Readonly<{
  eventId: string;
  /** This event as the operator's list gives it, or as this phone last kept it; undefined before either is there. */
  event: OperatorEvent | undefined;
  /** It could not be read, and this phone has no copy. */
  failed: boolean;
  /** Reads the event again: its name and what this operator may do. */
  refresh: () => Promise<void>;
  /** The event's words (FR-941, FR-942), read as the player app reads them; Questify's own until they are known. */
  terms: EventTerms;
  station: PickedStation | null;
  pickStation: (station: PickedStation | null) => void;
  stations: Stations;
  /** The sessions at the doors as they were last read, for the door that is opened next. */
  doors: { current: readonly DoorSession[] };
  /** Operator mode was opened at its Home, which goes on to the last station once. A link to a request does not. */
  entering: { current: boolean };
  /** What the scanners remember (station-flow.ts). */
  scans: { current: ScanMemory };
  /** The keys of what was asked and not yet answered: hand-overs, offers, reviews, replies, awards. */
  keys: Keys;
  /** The last people scanned, newest first, for an award by hand. */
  recent: readonly ScannedPlayer[];
  met: (player: ScannedPlayer) => void;
  /** FR-905: the owner removed this operator; leave operator mode with a note. */
  removed: () => void;
  /** Practice mode (FR-929, ADR-250): in memory only, never stored, so leaving staff mode or a restart turns it off. */
  practice: boolean;
  setPractice: (on: boolean) => void;
  /** What waits in the Inbox (T-310's count), one poll for the tab badge and Home; undefined before the first read. */
  waiting: Waiting | undefined;
  refreshWaiting: () => Promise<void>;
}>;

const OperatorContext = createContext<OperatorValue | undefined>(undefined);

/**
 * What was asked and not yet answered outlives the pages, and operator mode too: a new version of the terms leads out of
 * it, and whoever comes back asks under the same key.
 */
const keys = createKeys();
const scans = { current: NOTHING_SEEN };

/**
 * The event's words from its cached configuration, then the fresh one: the same copy and route the player app uses.
 * An operator who never joined a hidden event cannot read it (Q-216) and sees Questify's own words.
 */
function useEventTerms(eventId: string): EventTerms {
  const [terms, setTerms] = useState<EventTerms>(DEFAULT_TERMS);
  useEffect(() => {
    setTerms(DEFAULT_TERMS);
    let current = true;
    void loadEventConfig({ client: api.session, store: keyValueStore }, eventId, (loaded) => {
      if (current) {
        setTerms(loaded.terms);
      }
    });
    return () => {
      current = false;
    };
  }, [eventId]);
  return terms;
}

/** Enough to find the person who just stood here, and no list of everyone. */
const RECENT = 5;

/** The last few people of this shift. They live in memory only and go with operator mode. */
function useRecent() {
  const [recent, setRecent] = useState<readonly ScannedPlayer[]>([]);
  const met = useCallback(
    (player: ScannedPlayer) =>
      setRecent((now) =>
        [player, ...now.filter(({ username }) => username !== player.username)].slice(0, RECENT),
      ),
    [],
  );
  return { recent, met };
}

/** Operator mode inside one event (FR-907): the event, and the station kept on this phone between scans (FR-923). */
export function OperatorProvider({
  eventId,
  children,
}: Readonly<{ eventId: string; children: ReactNode }>) {
  const { event, station, failed, refresh, pickStation, removed } = useShift(eventId);
  const canScan = event?.abilities.includes("scan_quests") === true;
  const stations = useStations(eventId, canScan, { station, pickStation, removed });
  const [practice, setPractice] = useState(false);
  const { waiting, refreshWaiting } = useWaiting(eventId);
  const terms = useEventTerms(eventId);
  const { recent, met } = useRecent();
  const doors = useRef<readonly DoorSession[]>([]);
  const entering = useEntering(eventId);

  return (
    <OperatorContext
      value={{
        eventId,
        event,
        failed,
        refresh,
        terms,
        station,
        pickStation,
        stations,
        doors,
        entering,
        scans,
        keys,
        recent,
        met,
        removed,
        practice,
        setPractice,
        waiting,
        refreshWaiting,
      }}
    >
      <TermsScope terms={terms}>{children}</TermsScope>
    </OperatorContext>
  );
}

/** What the owner lets an operator do (`operators.ability.*`). */
export type Ability =
  | "award"
  | "hand_over"
  | "help_desk"
  | "review"
  | "scan_quests"
  | "show_rotating_qr"
  | "write_nfc";

/** Whether this operator may do it. The server decides again on every call. */
export function useAbility(): (ability: Ability) => boolean {
  const { event } = useOperator();
  return (ability) => event?.abilities.includes(ability) === true;
}

/** Whether this operator checks people in at the sessions: who scans does, unless the owner keeps them to some quests. */
export function useAtDoors(): boolean {
  const { event } = useOperator();
  return event?.abilities.includes("scan_quests") === true && event.questIds.length === 0;
}

/** The operator inside staff mode, or undefined outside it (the practice strip on the shared screen frame). */
export function useOptionalOperator(): OperatorValue | undefined {
  return useContext(OperatorContext);
}

export function useOperator(): OperatorValue {
  const value = useContext(OperatorContext);
  if (value === undefined) {
    throw new Error("useOperator must be used inside OperatorProvider.");
  }
  return value;
}
