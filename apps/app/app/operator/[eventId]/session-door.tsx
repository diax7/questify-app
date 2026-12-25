import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { api } from "#src/api/app-session.ts";
import { useSignal } from "#src/api/signal.ts";
import { AppText } from "#src/components/AppText.tsx";
import { CameraPage } from "#src/components/CameraPage.tsx";
import { Loaded } from "#src/components/Loaded.tsx";
import { RehearsalStrip } from "#src/components/RehearsalStrip.tsx";
import { Screen } from "#src/components/Screen.tsx";
import { StateView } from "#src/components/StateView.tsx";
import { isRehearsalStatus } from "#src/event/rehearsal.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { Coming } from "#src/operator/Coming.tsx";
import { useOperator } from "#src/operator/OperatorContext.tsx";
import { PracticeLocked } from "#src/operator/Practice.tsx";
import type { Result } from "#src/operator/ResultCover.tsx";
import { doorWords } from "#src/operator/results.ts";
import type { Reply } from "#src/operator/scanner.ts";
import { ScanStage, SoundButton } from "#src/operator/ScanStage.tsx";
import { checkInPlayer, firstDoor, justIn, type DoorSession } from "#src/operator/session-door.ts";
import { SessionRows, useSessionFacts } from "#src/operator/SessionRows.tsx";
import { useNoReply } from "#src/operator/use-answer.tsx";
import { useDoors, type Doors } from "#src/operator/use-door.ts";
import type { Read } from "#src/questify/use-read.ts";

/** Sends a code to the session's door and puts its answer into words. */
function useDoorSend({ id, title }: DoorSession) {
  const { t, language } = useI18n();
  const { met, terms } = useOperator();
  const noReply = useNoReply();
  return async (code: string, _key: string, again: boolean): Promise<Reply<Result>> => {
    const answer = await checkInPlayer(api.session, id, code);
    if (answer.kind !== "result") return noReply(answer);
    const result = again ? justIn(answer.result) : answer.result;
    if (result.player !== null) met(result.player);
    const session = textIn(title, language);
    return { kind: "shown", shown: doorWords(result, session, { t, language }, terms) };
  };
}

function DoorScanner({
  session,
  others,
  choose,
}: Readonly<{
  session: DoorSession;
  others: readonly DoorSession[];
  choose: (session: DoorSession) => void;
}>) {
  const { t, language } = useI18n();
  const { event } = useOperator();
  const { when, who } = useSessionFacts()(session);
  const send = useDoorSend(session);
  const list = (close: () => void) => (
    <SessionRows
      sessions={others}
      chosen={session.id}
      onPick={(next) => {
        choose(next);
        close();
      }}
    />
  );
  return (
    <ScanStage
      title={t("door.title")}
      about={textIn(session.title, language)}
      choice={others.length < 2 ? undefined : { label: t("door.pick"), list }}
      strip={<RehearsalStrip shown={isRehearsalStatus(event?.statusNow)} />}
      place={`session/${session.id}`}
      send={send}
      unknown={t("door.invalid")}
    >
      <View style={s.facts}>
        <AppText variant="label" style={s.fact}>
          {when}
        </AppText>
        <AppText variant="label" style={s.fact}>
          {who}
        </AppText>
      </View>
    </ScanStage>
  );
}

/** The sessions are on their way: the page is a scanner already, under the name it will keep. */
function DoorComing() {
  const { t } = useI18n();
  const { eventId } = useOperator();
  return (
    <CameraPage
      title={t("door.title")}
      back={`/operator/${eventId}`}
      action={<SoundButton />}
      on={false}
      onRead={() => undefined}
      instead={<Coming />}
    />
  );
}

function PickSession({
  doors,
  choose,
}: Readonly<{ doors: Read<Doors>; choose: (session: DoorSession) => void }>) {
  const { t } = useI18n();
  const { eventId } = useOperator();
  return (
    <Screen title={t("door.title")} back={`/operator/${eventId}`} pull={doors}>
      <Loaded read={doors}>
        {({ off, sessions }) =>
          sessions.length === 0 ? (
            <StateView art="session-talk" title={off ?? t("door.none")} />
          ) : (
            <SessionRows sessions={sessions} onPick={choose} />
          )
        }
      </Loaded>
    </Screen>
  );
}

/** The door this phone stands at, null until there is one, and the others there are. */
function useStanding(doors: Read<Doors>, asked: string | undefined) {
  const { doors: kept } = useOperator();
  const [chosen, choose] = useState<DoorSession | null>(null);
  const now = doors.data?.sessions ?? null;
  const first = firstDoor(now, kept.current, asked);
  if (chosen === null && first !== undefined) choose(first);
  return { chosen, choose, others: now ?? kept.current };
}

/**
 * The door check-in (FR-1791, T-505): each player's My QR is scanned at the session's door. The only session at the door
 * now, or the one Home opened, needs no picking. It stays chosen when its time is over: the door then says so itself.
 */
function SessionDoor() {
  const { session: asked } = useLocalSearchParams<{ session?: string }>();
  const lost = useSignal() === "lost";
  const doors = useDoors();
  const { chosen, choose, others } = useStanding(doors, asked);
  if (chosen !== null) return <DoorScanner session={chosen} others={others} choose={choose} />;
  // Without a connection there is nothing to wait for: the page says so, with the way on.
  const waits = doors.data === null && !doors.failed && !lost;
  return waits ? <DoorComing /> : <PickSession doors={doors} choose={choose} />;
}

/** Practice never records attendance or awards session points. */
export default function SessionDoorScreen() {
  const { eventId } = useOperator();
  return (
    <PracticeLocked title="door.title" back={`/operator/${eventId}`}>
      <SessionDoor />
    </PracticeLocked>
  );
}

const s = StyleSheet.create({
  facts: { alignItems: "center", paddingVertical: 4 },
  fact: { fontSize: 16, lineHeight: 24, textAlign: "center" },
});
