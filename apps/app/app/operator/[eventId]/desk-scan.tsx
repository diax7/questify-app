import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { api } from "#src/api/app-session.ts";
import { useSignal } from "#src/api/signal.ts";
import { Alarm, Button, Field } from "#src/components/Controls.tsx";
import { Loaded } from "#src/components/Loaded.tsx";
import { RehearsalStrip } from "#src/components/RehearsalStrip.tsx";
import { Screen } from "#src/components/Screen.tsx";
import { isRehearsalStatus } from "#src/event/rehearsal.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { ListSkeleton } from "#src/motion/Skeleton.tsx";
import type { DeskInfo } from "#src/operator/desk.ts";
import { DeskPlayer } from "#src/operator/DeskPlayer.tsx";
import { feel } from "#src/operator/feel.ts";
import { findAtDesk, lookUpAtDesk } from "#src/operator/operator-api.ts";
import { useOperator } from "#src/operator/OperatorContext.tsx";
import { OtherWay } from "#src/operator/OtherWay.tsx";
import { PracticeLocked } from "#src/operator/Practice.tsx";
import type { Result } from "#src/operator/ResultCover.tsx";
import { deskWords } from "#src/operator/results.ts";
import type { Reply } from "#src/operator/scanner.ts";
import { ScanStage } from "#src/operator/ScanStage.tsx";
import { dealtWith } from "#src/operator/station-flow.ts";
import {
  Answered,
  useAnswer,
  useNoReply,
  useTroubleLine,
  type Say,
} from "#src/operator/use-answer.tsx";
import { useDesk } from "#src/operator/use-desk.ts";
import { useHere } from "#src/operator/use-every.ts";
import { useStepBack } from "#src/operator/use-step-back.ts";
import type { Visit } from "#src/operator/use-visit.ts";
import type { Read } from "#src/questify/use-read.ts";

const PLACE = "desk";

/** The desk goes round: the camera (or the search), the player with their prizes, and the camera again. */
type Stage =
  | Readonly<{ at: "camera"; first?: Result | undefined }>
  | Readonly<{ at: "search" }>
  | Readonly<{ at: "player"; visit: Visit; turn: number }>;

type Part = Readonly<{ desk: Read<DeskInfo>; open: (visit: Visit) => void }>;

/** Someone was found: their page opens, or there is only something to say, so the next one can come (`deskWords`). */
function useFound({ desk, open }: Part) {
  const { t, language } = useI18n();
  return (visit: Visit): Result | null => {
    const words = deskWords(visit.found, desk.data, { t, language });
    if (words === null) open(visit);
    return words;
  };
}

/** The camera of the desk (FR-925): it never awards points (FR-926). */
function DeskCamera({
  first,
  search,
  ...part
}: Part & Readonly<{ first: Result | undefined; search: () => void }>) {
  const { t } = useI18n();
  const { event, eventId } = useOperator();
  const noReply = useNoReply();
  const found = useFound(part);
  const send = async (code: string): Promise<Reply<Result>> => {
    const answer = await lookUpAtDesk(api.session, eventId, code);
    if (answer.kind !== "lookup") return noReply(answer);
    const { lookup } = answer;
    if (lookup.kind === "refused")
      return { kind: "shown", shown: { look: "red", word: t(lookup.reason) } };
    const words = found({ found: lookup, source: { kind: "code", value: code } });
    return words === null ? { kind: "taken" } : { kind: "shown", shown: words };
  };
  return (
    <ScanStage
      title={t("operator.desk")}
      back={`/operator/${eventId}/desk`}
      strip={<RehearsalStrip shown={isRehearsalStatus(event?.statusNow)} />}
      place={PLACE}
      send={send}
      unknown={t("operator.red.invalidCode")}
      unanswered={t("state.failed")}
      first={first}
    >
      <OtherWay label={t("shift.search")} onPress={search} />
    </ScanStage>
  );
}

/** Looks a member up by their exact name or number (FR-1848). What is wrong with the words stands under them. */
function useSearch(part: Part, say: Say) {
  const { t } = useI18n();
  const { eventId } = useOperator();
  const troubleLine = useTroubleLine();
  const found = useFound(part);
  const here = useHere();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const find = async (value: string) => {
    if (busy || value === "") return;
    setBusy(true);
    setProblem(null);
    const answer = await findAtDesk(api.session, eventId, value);
    if (!here.current) return;
    setBusy(false);
    if (answer.kind !== "lookup") return setProblem(troubleLine(answer));
    const { lookup } = answer;
    if (lookup.kind === "refused") return setProblem(t(lookup.reason));
    const words = found({ found: lookup, source: { kind: "typed", value } });
    if (words !== null) say(words);
  };
  return { busy, problem, find, forget: () => setProblem(null) };
}

/**
 * FR-1848: by exact username or mobile number, for a code that will not scan. The `name` that was tapped in the desk's list
 * is looked up at once; only when that fails does the form come, with the name in it.
 */
function DeskSearch({
  back,
  name,
  ...part
}: Part & Readonly<{ back: () => void; name: string | undefined }>) {
  const { t } = useI18n();
  const { say, over } = useAnswer();
  const { busy, problem, find, forget } = useSearch(part, say);
  const lost = useSignal() === "lost";
  const [query, setQuery] = useState(name ?? "");
  const [opening, setOpening] = useState(name !== undefined);
  const value = query.trim();
  useStepBack(back);
  useEffect(() => {
    if (name !== undefined) void find(name).then(() => setOpening(false));
    // Once, for the name this page was opened with.
  }, []);
  if (opening)
    return (
      <Screen title={t("operator.desk")} back={back}>
        <ListSkeleton rows={2} />
      </Screen>
    );
  return (
    <Answered over={over}>
      <Screen
        title={t("shift.search")}
        back={back}
        scroll
        footer={
          <Button
            tall={56}
            label={t("operator.desk.find")}
            busy={busy}
            disabled={lost || value === ""}
            onPress={() => void find(value)}
          />
        }
      >
        <Field
          label={t("operator.desk.findHint")}
          autoFocus={name === undefined}
          autoCapitalize="none"
          autoCorrect={false}
          editable={!busy}
          returnKeyType="search"
          value={query}
          onChangeText={(next) => {
            setQuery(next);
            forget();
          }}
          onSubmitEditing={() => void find(value)}
        />
        {problem === null ? null : <Alarm text={problem} />}
      </Screen>
    </Answered>
  );
}

function DeskRound() {
  const { t } = useI18n();
  const { find, player } = useLocalSearchParams<{ find?: string; player?: string }>();
  const { eventId, met, scans } = useOperator();
  const desk = useDesk();
  const typed = find !== undefined || player !== undefined;
  const [stage, setStage] = useState<Stage>(typed ? { at: "search" } : { at: "camera" });

  const open = (visit: Visit) => {
    met(visit.found.player);
    // The desk's hours may have changed since the last player.
    desk.retry();
    setStage({ at: "player", visit, turn: Date.now() });
  };
  /** The next player: from the list again, or from the camera, where the one who just stood here is no new scan. */
  const next = ({ source }: Visit, last?: Result) => {
    if (player !== undefined && last === undefined && router.canGoBack()) return router.back();
    if (source.kind === "code") {
      const scan = { code: source.value, place: PLACE };
      scans.current = dealtWith(scans.current, scan, Date.now());
    }
    if (last !== undefined) feel(last.look);
    setStage({ at: "camera", first: last });
  };

  if (stage.at === "search") {
    const back = () => (typed && router.canGoBack() ? router.back() : setStage({ at: "camera" }));
    return <DeskSearch name={player} desk={desk} open={open} back={back} />;
  }
  if (stage.at === "camera") {
    const search = () => setStage({ at: "search" });
    return <DeskCamera desk={desk} open={open} first={stage.first} search={search} />;
  }
  const { visit, turn } = stage;
  if (desk.data === null)
    return (
      <Screen title={t("operator.desk")} back={`/operator/${eventId}/desk`}>
        <Loaded read={desk}>{() => null}</Loaded>
      </Screen>
    );
  return (
    <DeskPlayer key={turn} visit={visit} desk={desk.data} leave={(last) => next(visit, last)} />
  );
}

/**
 * The prize desk at work (T-206): scan the player's My QR, or find them by name or phone, hand over what they reserved
 * once they confirmed it in their own app (ADR-137), and on to the next one. Locked while practice mode is on (ADR-250):
 * it writes real records.
 */
export default function DeskScanScreen() {
  const { eventId } = useOperator();
  return (
    <PracticeLocked title="operator.desk" back={`/operator/${eventId}/desk`}>
      <DeskRound />
    </PracticeLocked>
  );
}
