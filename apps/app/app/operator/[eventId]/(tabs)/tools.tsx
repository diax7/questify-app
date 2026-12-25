import { joinCard, type MessageKey } from "@questify/shared";
import { router } from "expo-router";
import { useState, useSyncExternalStore } from "react";
import { api, keyValueStore } from "#src/api/app-session.ts";
import { randomUuid } from "#src/api/uuid.ts";
import { questArt } from "#src/art/meaning.ts";
import { Alarm, Button } from "#src/components/Controls.tsx";
import { RehearsalStrip } from "#src/components/RehearsalStrip.tsx";
import { Row, Rows, type RowProps } from "#src/components/Row.tsx";
import { Screen } from "#src/components/Screen.tsx";
import { SwitchRow } from "#src/components/SwitchRow.tsx";
import { isRehearsalStatus } from "#src/event/rehearsal.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { operatorSounds } from "#src/operator/feel.ts";
import { playAsPlayer } from "#src/operator/operator-api.ts";
import {
  useAbility,
  useAtDoors,
  useOperator,
  type Ability,
} from "#src/operator/OperatorContext.tsx";
import { useTroubleLine } from "#src/operator/use-answer.tsx";
import { useHere } from "#src/operator/use-every.ts";

type ToolRow = Pick<RowProps, "art" | "icon"> &
  Readonly<{
    needs: Ability;
    title: MessageKey;
    page:
      | "award"
      | "review"
      | "session-door"
      | "nfc-write"
      | "rotating-qr"
      | "pair-device"
      | "my-devices";
  }>;

/** Manual award stands first (OPERATOR_MODE 3.5). A thing of the game has its picture, a tool its line icon. */
const TOOLS: readonly ToolRow[] = [
  { needs: "award", page: "award", title: "operator.award.title", art: "op-award" },
  {
    needs: "review",
    page: "review",
    title: "operators.ability.review",
    art: questArt("submission").icon,
  },
  { needs: "scan_quests", page: "session-door", title: "door.title", art: "op-door" },
  {
    needs: "show_rotating_qr",
    page: "rotating-qr",
    title: "operator.rotating",
    icon: "qr-code-outline",
  },
  {
    needs: "write_nfc",
    page: "nfc-write",
    title: "operator.nfc.write",
    icon: "pricetag-outline",
  },
  {
    needs: "show_rotating_qr",
    page: "pair-device",
    title: "operator.devices.pair",
    icon: "link-outline",
  },
  {
    needs: "show_rotating_qr",
    page: "my-devices",
    title: "operator.devices.mine",
    icon: "tablet-portrait-outline",
  },
];

/** The tools the owner gave this operator, and no word about the others (FR-922). */
function ToolRows() {
  const { t } = useI18n();
  const { eventId } = useOperator();
  const can = useAbility();
  const atDoors = useAtDoors();
  const mine = TOOLS.filter(
    ({ needs, page }) => can(needs) && (atDoors || page !== "session-door"),
  );
  return (
    <Rows>
      {mine.map(({ page, title, art, icon }) => (
        <Row
          key={page}
          low
          art={art}
          icon={icon}
          title={t(title)}
          onPress={() => router.navigate(`/operator/${eventId}/${page}`)}
        />
      ))}
    </Rows>
  );
}

/** Practice for those who scan (FR-929), and the sound of the answers, apart from the player's own (R15). */
function Switches() {
  const { practice, setPractice } = useOperator();
  const scans = useAbility()("scan_quests");
  const { change, enabled, subscribe } = operatorSounds;
  const sound = useSyncExternalStore(subscribe, enabled, enabled);
  return (
    <>
      {scans ? (
        <SwitchRow
          title="operator.practice.title"
          about="operator.practice.hint"
          on={practice}
          disabled={false}
          onChange={setPractice}
        />
      ) : null}
      <SwitchRow
        title="crew.sound"
        on={sound}
        disabled={false}
        onChange={(on) => change(keyValueStore, on)}
      />
    </>
  );
}

/** Into the event as a player, for an operator the owner lets play (FR-906, FR-907). Practice first has to end. */
function PlayButton() {
  const { t } = useI18n();
  const { eventId, practice } = useOperator();
  const troubleLine = useTroubleLine();
  const here = useHere();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const play = async () => {
    setBusy(true);
    setProblem(null);
    const answer = await playAsPlayer(api.session, eventId, joinCard().version, randomUuid());
    if (!here.current) return;
    setBusy(false);
    if (answer.kind === "joined") return router.replace(`/event/${eventId}`);
    setProblem(troubleLine(answer));
  };
  return (
    <>
      {problem === null ? null : <Alarm text={problem} />}
      <Button
        kind="quiet"
        tall={56}
        label={t("operator.switchToPlayer")}
        busy={busy}
        disabled={practice}
        onPress={() => void play()}
      />
    </>
  );
}

/** Operator Tools (FR-922): what the owner lets this operator do, practice and sound, and the ways out. */
export default function ToolsTab() {
  const { t } = useI18n();
  const { event } = useOperator();
  return (
    <Screen
      title={t("operator.tools")}
      strip={<RehearsalStrip shown={isRehearsalStatus(event?.statusNow)} />}
      scroll
    >
      <ToolRows />
      <Switches />
      {event?.canPlay === true ? <PlayButton /> : null}
      <Button
        kind="quiet"
        tall={56}
        label={t("shift.leave")}
        onPress={() => router.replace("/home")}
      />
    </Screen>
  );
}
