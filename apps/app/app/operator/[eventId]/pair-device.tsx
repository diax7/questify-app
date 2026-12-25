import { formatNumber } from "@questify/shared";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { api } from "#src/api/app-session.ts";
import { useSignal } from "#src/api/signal.ts";
import { IDEA_ART, questArt } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";
import { CameraPage, type Notice } from "#src/components/CameraPage.tsx";
import { Card, Section } from "#src/components/Card.tsx";
import { Alarm, Button, Field } from "#src/components/Controls.tsx";
import { InfoTip } from "#src/components/InfoTip.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { Screen } from "#src/components/Screen.tsx";
import { Sheet } from "#src/components/Sheet.tsx";
import { Failed, StateView } from "#src/components/StateView.tsx";
import { questCodeOrigin } from "#src/event/scan.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { DEVICE } from "#src/operator/device-look.ts";
import {
  fetchDevices,
  pairingCodeOf,
  scannedPairingCode,
  type DevicesPage,
  type StationQuest,
} from "#src/operator/devices.ts";
import { useOperator } from "#src/operator/OperatorContext.tsx";
import { OtherWay } from "#src/operator/OtherWay.tsx";
import { PracticeLocked } from "#src/operator/Practice.tsx";
import { REPEAT_MS } from "#src/operator/station-flow.ts";
import { pageOf, Tool, useTool, type ToolPage } from "#src/operator/Tool.tsx";
import { usePairing, type Pairing, type PairStage } from "#src/operator/use-pairing.ts";
import type { Read } from "#src/questify/use-read.ts";

const EXTRA_ORIGIN = questCodeOrigin(process.env["EXPO_PUBLIC_QUEST_CODE_ORIGIN"], __DEV__);
const LABEL_MAX = 40;
/** Eight characters, and room for the dashes and spaces a person may type between them. */
const CODE_MAX = 12;

/** The code read off the screen by a person, for a camera that cannot. */
function TypeCode({
  visible,
  close,
  pairing,
}: Readonly<{ visible: boolean; close: () => void; pairing: Pairing }>) {
  const { t } = useI18n();
  const [typed, setTyped] = useState("");
  const { busy, check, problem } = pairing;
  const code = pairingCodeOf(typed);
  const send = () => (code === undefined || busy ? undefined : void check(code));
  return (
    <Sheet
      visible={visible}
      title={t("crew.typeCode")}
      busy={busy}
      onClose={close}
      footer={
        <Button
          tall={56}
          label={t("devices.check")}
          busy={busy}
          disabled={code === undefined}
          onPress={send}
        />
      }
    >
      <Field
        label={t("devices.code")}
        autoFocus
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={CODE_MAX}
        value={typed}
        editable={!busy}
        onChangeText={setTyped}
        onSubmitEditing={send}
      />
      {problem === null ? null : <Alarm text={problem} />}
    </Sheet>
  );
}

/** A check on its way, or what was wrong with the last code: never under a sheet that says it itself. */
function usePairNotice({ busy, problem }: Pairing, typing: boolean): Notice | null {
  const { t } = useI18n();
  if (typing) return null;
  if (busy) return { text: t("crew.checking"), look: "busy" };
  return problem === null ? null : { text: problem, look: "wrong" };
}

/** The camera on the QR of a pairing page. Only a Questify `/pair#` address is taken, and once for as long as it is held. */
function PairCamera({ pairing, retry }: Readonly<{ pairing: Pairing; retry: () => void }>) {
  const { t } = useI18n();
  const { eventId } = useOperator();
  const lost = useSignal() === "lost";
  const [typing, setTyping] = useState(false);
  const last = useRef({ seen: "", until: 0 });
  const { busy, check, setProblem } = pairing;
  const notice = usePairNotice(pairing, typing);
  const read = (seen: string) => {
    if (busy || typing) return;
    const now = Date.now();
    const held = seen === last.current.seen && now < last.current.until;
    last.current = { seen, until: now + REPEAT_MS };
    if (held) return;
    const code = scannedPairingCode(seen, EXTRA_ORIGIN);
    if (code === null) return setProblem(t("crew.wrongPair"));
    void check(code);
  };
  return (
    <CameraPage
      title={t("operator.devices.pair")}
      back={`/operator/${eventId}/tools`}
      on={!lost}
      onRead={read}
      read={busy}
      notice={notice}
      instead={lost ? <Failed onRetry={retry} busy={false} /> : undefined}
    >
      <OtherWay
        label={t("crew.typeCode")}
        disabled={lost}
        onPress={() => {
          setProblem(null);
          setTyping(true);
        }}
      />
      <TypeCode visible={typing} close={() => setTyping(false)} pairing={pairing} />
    </CameraPage>
  );
}

type Found = Extract<PairStage, { at: "device" }>;

/** The quests this kind of screen can be paired for, inside the operator's limit. */
const questsFor = ({ device }: Found, page: DevicesPage | null): readonly StationQuest[] =>
  (device.kind === "kiosk" ? page?.kioskQuests : page?.quests) ?? [];

function QuestRows({
  quests,
  chosen,
  choose,
}: Readonly<{
  quests: readonly StationQuest[];
  chosen: string | undefined;
  choose: (id: string) => void;
}>) {
  const { t, language } = useI18n();
  return (
    <Rows>
      {quests.map(({ id, points, title }) => (
        <Row
          key={id}
          art={questArt("scan_qr").icon}
          title={textIn(title, language)}
          note={t("station.points", { points: formatNumber(points, language) })}
          selected={id === chosen}
          onPress={() => choose(id)}
        />
      ))}
    </Rows>
  );
}

/** What the screen said it is, the quest it is for, and the name it goes by. */
function PairForm({
  stage,
  pairing,
  tool,
}: Readonly<{ stage: Found; pairing: Pairing; tool: Read<ToolPage<DevicesPage>> }>) {
  const { t } = useI18n();
  const { code, device } = stage;
  const { again, busy, pair, problem } = pairing;
  const quests = questsFor(stage, pageOf(tool));
  const [picked, choose] = useState<string>();
  const [label, setLabel] = useState("");
  // The only quest there is needs no choosing.
  const questId = quests.length === 1 ? quests[0]?.id : picked;
  const name = label.trim();
  const send = () =>
    questId === undefined
      ? undefined
      : void pair({ code, kind: device.kind, questId, label: name });
  return (
    <Screen
      title={t("operator.devices.pair")}
      back={again}
      scroll
      footer={
        quests.length === 0 ? undefined : (
          <Button
            tall={56}
            label={t("devices.confirm")}
            busy={busy}
            disabled={questId === undefined || name === ""}
            onPress={send}
          />
        )
      }
    >
      <Rows>
        <Row
          icon={DEVICE[device.kind].icon}
          title={t(DEVICE[device.kind].name)}
          note={
            device.client === ""
              ? t("devices.clientUnknown")
              : t("devices.client", { client: device.client })
          }
        />
      </Rows>
      <Tool read={tool} art={IDEA_ART.device} rows={2}>
        {() =>
          quests.length === 0 ? (
            <StateView
              size="section"
              art={questArt("scan_qr").icon}
              title={t(
                device.kind === "kiosk"
                  ? "operator.devices.noKioskQuests"
                  : "operator.devices.noQuests",
              )}
            />
          ) : (
            <>
              <Section title={t("operator.rotating.pick")}>
                <QuestRows quests={quests} chosen={questId} choose={choose} />
              </Section>
              <Field
                label={t("devices.label")}
                placeholder={t("devices.labelHint")}
                maxLength={LABEL_MAX}
                value={label}
                editable={!busy}
                onChangeText={setLabel}
              />
              {problem === null ? null : <Alarm text={problem} />}
            </>
          )
        }
      </Tool>
    </Screen>
  );
}

/** Big screens show the whole event, so only the dashboard pairs them. */
function NotHere({ again }: Readonly<{ again: () => void }>) {
  const { t } = useI18n();
  return (
    <Screen title={t("operator.devices.pair")} back={again}>
      <StateView
        art={IDEA_ART.device}
        title={t(DEVICE.screen.name)}
        fact={t("operator.devices.stationsOnly")}
        action={{ label: t("common.back"), onPress: again }}
      />
    </Screen>
  );
}

/** Paired. A kiosk stands alone among people, so its tablet is locked to the page next: how is one tap away. */
function Paired({
  stage: { kind, label },
  again,
}: Readonly<{ stage: Extract<PairStage, { at: "done" }>; again: () => void }>) {
  const { t } = useI18n();
  const { eventId } = useOperator();
  const name = t(DEVICE[kind].name);
  return (
    <Screen title={t("operator.devices.pair")} back={`/operator/${eventId}/tools`} scroll>
      <StateView
        alert
        art={IDEA_ART.done}
        title={t("operator.devices.done", { label })}
        action={{ label: t("operator.devices.pair"), onPress: again }}
        second={{
          label: t("operator.devices.mine"),
          onPress: () => router.replace(`/operator/${eventId}/my-devices`),
        }}
      />
      {kind === "kiosk" ? (
        <Card>
          <InfoTip info={t("devices.kioskTip")} subject={name}>
            <AppText variant="label">{name}</AppText>
          </InfoTip>
        </Card>
      ) : null}
    </Screen>
  );
}

/**
 * Staff mode's Pair a device (T-309, FR-1713, ADR-239): the QR a station or kiosk page shows, or its code typed; what the
 * screen said it is; its quest (one with the screen QR for a station, the kiosk for a kiosk) and its name.
 */
function PairDevice() {
  const pairing = usePairing();
  const { again, stage } = pairing;
  const tool = useTool((event) => fetchDevices(api.session, event));
  if (stage.at === "code") return <PairCamera pairing={pairing} retry={tool.retry} />;
  if (stage.at === "done") return <Paired stage={stage} again={again} />;
  if (stage.device.kind === "screen") return <NotHere again={again} />;
  return <PairForm stage={stage} pairing={pairing} tool={tool} />;
}

/** Locked while practice mode is on (ADR-250): this tool writes real records. */
export default function PairDeviceScreen() {
  const { eventId } = useOperator();
  return (
    <PracticeLocked title="operator.devices.pair" back={`/operator/${eventId}/tools`}>
      <PairDevice />
    </PracticeLocked>
  );
}
