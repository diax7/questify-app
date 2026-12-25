import { formatNumber } from "@questify/shared";
import { router, useFocusEffect } from "expo-router";
import { useCallback } from "react";
import type { Pull } from "#src/api/use-fresh.ts";
import { Section } from "#src/components/Card.tsx";
import { Loaded } from "#src/components/Loaded.tsx";
import { RehearsalStrip } from "#src/components/RehearsalStrip.tsx";
import { RoundButton } from "#src/components/RoundButton.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { Screen } from "#src/components/Screen.tsx";
import { isRehearsalStatus } from "#src/event/rehearsal.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { NoStations } from "#src/operator/NoStations.tsx";
import { useAbility, useAtDoors, useOperator } from "#src/operator/OperatorContext.tsx";
import { SessionRows } from "#src/operator/SessionRows.tsx";
import { StationCard } from "#src/operator/StationCard.tsx";
import { StationRows } from "#src/operator/StationRows.tsx";
import { useDoors, type Doors } from "#src/operator/use-door.ts";
import { useHalfMinutes, useStationToday } from "#src/operator/use-station-today.ts";
import { Bell } from "#src/event/EventBar.tsx";
import type { Read } from "#src/questify/use-read.ts";

/**
 * Opened at Home, the mode goes on to the camera of the station this phone was last at. Only once, so Back leads here;
 * and only from here, so a push that opened a request is not taken over.
 */
function useEntry() {
  const { entering, eventId, station } = useOperator();
  const canScan = useAbility()("scan_quests");
  const next = canScan && station !== null ? (`/operator/${eventId}/station-scan` as const) : null;
  useFocusEffect(
    useCallback(() => {
      if (!entering.current) return;
      entering.current = false;
      if (next !== null) router.navigate(next);
    }, [entering, next]),
  );
}

/** Everything Home shows, read again by one pull. */
function usePullAll(parts: readonly Pull[]): Pull {
  const { refresh, refreshWaiting } = useOperator();
  return {
    pulling: parts.some((part) => part.pulling),
    pull: () => {
      void refresh();
      void refreshWaiting();
      for (const part of parts) part.pull();
    },
  };
}

/** No station yet: the list, and the camera of the one that is picked (FR-921). `alone`: no session's door under it. */
function FirstStation({ alone }: Readonly<{ alone: boolean }>) {
  const { t } = useI18n();
  const { eventId, stations } = useOperator();
  if (stations.data?.length === 0) return <NoStations size={alone ? "page" : "section"} />;
  return (
    <Section title={t("operator.pickStation")}>
      <Loaded read={stations} rows={3} size="section">
        {(list) => (
          <StationRows
            stations={list}
            onPicked={() => router.navigate(`/operator/${eventId}/station-scan`)}
          />
        )}
      </Loaded>
    </Section>
  );
}

/** What someone who scans has to do here: their station, and the sessions at the door now. */
function ScanWork({
  today,
  doors,
}: Readonly<{ today: ReturnType<typeof useStationToday>; doors: Read<Doors> }>) {
  const { station } = useOperator();
  const alone = (doors.data?.sessions.length ?? 0) === 0;
  return (
    <>
      {station === null ? (
        <FirstStation alone={alone} />
      ) : (
        <StationCard station={station} today={today} />
      )}
      <DoorsNow doors={doors} />
    </>
  );
}

/** The sessions whose door is open now. When they cannot be read, the way to the door page stays. */
function DoorsNow({ doors }: Readonly<{ doors: Read<Doors> }>) {
  const { t } = useI18n();
  const { eventId } = useOperator();
  const door = `/operator/${eventId}/session-door` as const;
  if (doors.data === null) {
    if (!doors.failed) return null;
    return (
      <Rows>
        <Row art="op-door" title={t("door.title")} onPress={() => router.navigate(door)} />
      </Rows>
    );
  }
  if (doors.data.sessions.length === 0) return null;
  return (
    <Section title={t("door.title")}>
      <SessionRows
        sessions={doors.data.sessions}
        onPick={({ id }) => router.navigate(`${door}?session=${id}`)}
      />
    </Section>
  );
}

/** For staff who scan nobody: the work they do have. */
function OtherWork() {
  const { t, language } = useI18n();
  const { eventId, waiting } = useOperator();
  const can = useAbility();
  const count = waiting?.kind === "count" ? formatNumber(waiting.total, language) : undefined;
  return (
    <Rows>
      {can("hand_over") ? (
        <Row
          art="op-desk"
          title={t("operator.desk")}
          onPress={() => router.navigate(`/operator/${eventId}/desk`)}
        />
      ) : null}
      {can("review") || can("help_desk") ? (
        <Row
          art="op-inbox"
          title={t("operator.inbox")}
          note={count === undefined ? undefined : t("operator.stationToday.waiting", { count })}
          onPress={() => router.navigate(`/operator/${eventId}/inbox`)}
        />
      ) : null}
      <Row
        art="op-tools"
        title={t("operator.tools")}
        onPress={() => router.navigate(`/operator/${eventId}/tools`)}
      />
    </Rows>
  );
}

function HomeActions() {
  const { t } = useI18n();
  return (
    <>
      <Bell />
      <RoundButton
        icon="exit-outline"
        label={t("shift.leave")}
        onPress={() => router.replace("/home")}
      />
    </>
  );
}

/**
 * Operator Home (FR-921, FR-928): the station with its numbers, and the sessions at the door now. The bell opens the
 * notification center, where the owner's staff briefing (T-617) waits when push is not delivered.
 */
export default function OperatorHomeScreen() {
  const { t } = useI18n();
  const { event, stations } = useOperator();
  const canScan = useAbility()("scan_quests");
  const passed = useHalfMinutes();
  const today = useStationToday(passed);
  const doors = useDoors(useAtDoors(), passed);
  const pull = usePullAll([stations, today, doors]);
  useEntry();
  return (
    <Screen
      title={t("operator.mode")}
      action={<HomeActions />}
      strip={<RehearsalStrip shown={isRehearsalStatus(event?.statusNow)} />}
      scroll
      pull={pull}
    >
      {canScan ? <ScanWork today={today} doors={doors} /> : <OtherWork />}
    </Screen>
  );
}
