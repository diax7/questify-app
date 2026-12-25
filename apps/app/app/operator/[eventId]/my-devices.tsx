import { formatNumber } from "@questify/shared";
import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { api } from "#src/api/app-session.ts";
import { IDEA_ART } from "#src/art/meaning.ts";
import { Alarm, Button } from "#src/components/Controls.tsx";
import { RoundButton } from "#src/components/RoundButton.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { Screen } from "#src/components/Screen.tsx";
import { Sheet } from "#src/components/Sheet.tsx";
import { StateView } from "#src/components/StateView.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { DEVICE, deviceTone } from "#src/operator/device-look.ts";
import {
  deviceStatusKey,
  fetchDevices,
  revokeDevice,
  type MyDevice,
} from "#src/operator/devices.ts";
import { useOperator } from "#src/operator/OperatorContext.tsx";
import { PracticeLocked } from "#src/operator/Practice.tsx";
import { Tool, useTool } from "#src/operator/Tool.tsx";
import { useTroubleLine } from "#src/operator/use-answer.tsx";
import { useHere } from "#src/operator/use-every.ts";

/** One device: its name, its quest, whether it works, and the way to unpair it while it does. */
function DeviceRow({ device, unpair }: Readonly<{ device: MyDevice; unpair: () => void }>) {
  const { t, language } = useI18n();
  const { kind, label, quest, scans, status } = device;
  return (
    <Row
      icon={DEVICE[kind].icon}
      title={label}
      note={quest === null ? undefined : textIn(quest, language)}
      facts={
        <View style={s.facts}>
          <Tag tone={deviceTone(device)} label={t(deviceStatusKey(device))} />
          {scans === null ? null : (
            <Tag label={t("operator.devices.scans", { count: formatNumber(scans, language) })} />
          )}
        </View>
      }
      end={
        status === "active" ? (
          <RoundButton
            large
            icon="unlink-outline"
            label={`${t("devices.revoke")}: ${label}`}
            onPress={unpair}
          />
        ) : undefined
      }
    />
  );
}

/** Asked first: the screen in the hall goes blank at once. */
function UnpairSheet({
  device,
  close,
  done,
}: Readonly<{ device: MyDevice | null; close: () => void; done: () => void }>) {
  const { t } = useI18n();
  const { eventId } = useOperator();
  const troubleLine = useTroubleLine("crew.notSaved");
  const here = useHere();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const leave = () => {
    setProblem(null);
    close();
  };
  const unpair = async ({ id }: MyDevice) => {
    setBusy(true);
    setProblem(null);
    const answer = await revokeDevice(api.session, eventId, id);
    if (!here.current) return;
    setBusy(false);
    if (answer.kind !== "revoked") return setProblem(troubleLine(answer));
    leave();
    done();
  };
  return (
    <Sheet
      visible={device !== null}
      title={t("devices.revokeConfirm", { label: device?.label ?? "" })}
      closeLabel={t("common.cancel")}
      busy={busy}
      onClose={leave}
      footer={
        <Button
          kind="danger"
          tall={56}
          label={t("devices.revoke")}
          busy={busy}
          onPress={() => (device === null ? undefined : void unpair(device))}
        />
      }
    >
      {problem === null ? null : <Alarm text={problem} />}
    </Sheet>
  );
}

/**
 * Staff mode's My paired devices (T-309): the stations and kiosks this operator paired, each with its quest and state. An
 * operator unpairs only what they paired. The dashboard's Devices page lists every device.
 */
function MyDevices() {
  const { t } = useI18n();
  const { eventId } = useOperator();
  const devices = useTool((event) => fetchDevices(api.session, event));
  const [asked, ask] = useState<MyDevice | null>(null);
  const pair = () => router.navigate(`/operator/${eventId}/pair-device`);
  return (
    <Screen
      title={t("operator.devices.mine")}
      back={`/operator/${eventId}/tools`}
      action={<RoundButton icon="add" label={t("operator.devices.pair")} onPress={pair} />}
      scroll
      pull={devices}
    >
      <Tool read={devices} art={IDEA_ART.device}>
        {({ devices: mine }) =>
          mine.length === 0 ? (
            <StateView
              art={IDEA_ART.device}
              title={t("operator.devices.none")}
              action={{ label: t("operator.devices.pair"), onPress: pair }}
            />
          ) : (
            <Rows>
              {mine.map((device) => (
                <DeviceRow key={device.id} device={device} unpair={() => ask(device)} />
              ))}
            </Rows>
          )
        }
      </Tool>
      <UnpairSheet device={asked} close={() => ask(null)} done={devices.retry} />
    </Screen>
  );
}

/** Locked while practice mode is on (ADR-250): this tool writes real records. */
export default function MyDevicesScreen() {
  const { eventId } = useOperator();
  return (
    <PracticeLocked title="operator.devices.mine" back={`/operator/${eventId}/tools`}>
      <MyDevices />
    </PracticeLocked>
  );
}

const s = StyleSheet.create({
  facts: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4 },
});
