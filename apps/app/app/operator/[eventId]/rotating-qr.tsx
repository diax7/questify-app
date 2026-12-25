import { EXPEDITION as c, formatNumber } from "@questify/shared";
import { useKeepAwake } from "expo-keep-awake";
import { useState } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { api } from "#src/api/app-session.ts";
import { useSignal } from "#src/api/signal.ts";
import { questArt } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Button } from "#src/components/Controls.tsx";
import { QrCode } from "#src/components/QrCode.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { Screen } from "#src/components/Screen.tsx";
import { StateView } from "#src/components/StateView.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { Coming } from "#src/operator/Coming.tsx";
import { fetchDevices, type StationQuest } from "#src/operator/devices.ts";
import { useOperator } from "#src/operator/OperatorContext.tsx";
import { PracticeLocked } from "#src/operator/Practice.tsx";
import type { Result } from "#src/operator/ResultCover.tsx";
import { pageOf, Tool, useTool } from "#src/operator/Tool.tsx";
import { useScreenCode, type ScreenCodeRead } from "#src/operator/use-screen-code.ts";

/** In a browser without a wake lock there is nothing to let go of. */
const AWAKE = { suppressDeactivateWarnings: true };

/** Why there is no code, and the way to ask again. */
function NoCode({
  trouble,
  again,
  waits,
}: Readonly<{ trouble: Result | null }> & Pick<ScreenCodeRead, "again" | "waits">) {
  const { t } = useI18n();
  const cut = useSignal() === "lost";
  return (
    <StateView
      alert
      size="section"
      icon={trouble?.look === "red" ? "close-circle" : "cloud-offline"}
      title={cut ? t("state.offline") : (trouble?.word ?? t("state.failed"))}
      action={{ label: t("common.retry"), onPress: again, busy: waits }}
    />
  );
}

/** The code, or in its place what there is to know instead: the frame around it never changes its size. */
function Code({ read: { shown, ...ask }, size }: Readonly<{ read: ScreenCodeRead; size: number }>) {
  const { t } = useI18n();
  if (shown === null) return <Coming />;
  const { code, shut } = shown.turn;
  if (code !== null) return <QrCode text={code.url} size={size} label={t("station.scan")} />;
  if (shut !== null) return <StateView alert size="section" art="gate-closed" title={t(shut)} />;
  return <NoCode trouble={shown.trouble} {...ask} />;
}

/** One quest's code as wide as the phone, to hold out to people. It changes by itself, and the phone stays awake. */
function QuestCode({ quest }: Readonly<{ quest: StationQuest }>) {
  const { t, language } = useI18n();
  const { height, width } = useWindowDimensions();
  const read = useScreenCode(quest.id);
  useKeepAwake("rotating-qr", AWAKE);
  const size = Math.round(Math.min(width - 60, height * 0.56, 440));
  return (
    <View style={s.quest}>
      <AppText variant="title" style={s.centre}>
        {textIn(quest.title, language)}
      </AppText>
      <AppText variant="label" style={s.centre}>
        {t("station.points", { points: formatNumber(quest.points, language) })}
      </AppText>
      <View style={[s.frame, { width: size + 24, minHeight: size + 24 }]}>
        <Code read={read} size={size} />
      </View>
    </View>
  );
}

/**
 * Staff mode's Rotating QR (FR-314, FR-922): a quest with the screen QR inside the operator's limit, and its code, which
 * changes every 30 seconds. The only quest there is opens at once.
 */
function RotatingQr() {
  const { t, language } = useI18n();
  const { eventId } = useOperator();
  const tool = useTool((event) => fetchDevices(api.session, event));
  const [chosen, choose] = useState<StationQuest | null>(null);
  const quests = pageOf(tool)?.quests ?? [];
  const several = quests.length > 1;
  const quest = several ? chosen : quests[0];
  const leave = `/operator/${eventId}/tools` as const;
  const list = () => choose(null);
  if (quest !== null && quest !== undefined)
    return (
      <Screen
        title={t("operator.rotating")}
        back={several ? list : leave}
        scroll
        footer={
          several ? (
            <Button kind="quiet" tall={56} label={t("operator.rotating.pick")} onPress={list} />
          ) : undefined
        }
      >
        <QuestCode key={quest.id} quest={quest} />
      </Screen>
    );
  return (
    <Screen title={t("operator.rotating")} back={leave} scroll pull={tool}>
      <Tool read={tool} art={questArt("scan_qr").icon}>
        {(page) =>
          page.quests.length === 0 ? (
            <StateView art={questArt("scan_qr").icon} title={t("operator.devices.noQuests")} />
          ) : (
            <Rows>
              {page.quests.map((item) => (
                <Row
                  key={item.id}
                  art={questArt("scan_qr").icon}
                  title={textIn(item.title, language)}
                  note={t("station.points", { points: formatNumber(item.points, language) })}
                  onPress={() => choose(item)}
                />
              ))}
            </Rows>
          )
        }
      </Tool>
    </Screen>
  );
}

/** Locked while practice mode is on (ADR-250): this tool writes real records. */
export default function RotatingQrScreen() {
  const { eventId } = useOperator();
  return (
    <PracticeLocked title="operator.rotating" back={`/operator/${eventId}/tools`}>
      <RotatingQr />
    </PracticeLocked>
  );
}

const s = StyleSheet.create({
  quest: { alignItems: "center", gap: 6 },
  centre: { textAlign: "center" },
  frame: {
    marginTop: 8,
    padding: 10,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 20,
    borderWidth: 2,
    borderColor: c.gold,
    backgroundColor: "#ffffff",
  },
});
