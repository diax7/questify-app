import { formatNumber } from "@questify/shared";
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { Loaded } from "#src/components/Loaded.tsx";
import { RehearsalStrip } from "#src/components/RehearsalStrip.tsx";
import { Screen } from "#src/components/Screen.tsx";
import { isRehearsalStatus } from "#src/event/rehearsal.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { NoStations } from "#src/operator/NoStations.tsx";
import { useAbility, useOperator, type PickedStation } from "#src/operator/OperatorContext.tsx";
import { OtherWay } from "#src/operator/OtherWay.tsx";
import { ScanStage } from "#src/operator/ScanStage.tsx";
import { StationRows } from "#src/operator/StationRows.tsx";
import { useStationSend } from "#src/operator/use-station-send.ts";

/** Under the thumb: what this operator did here today, and the way for a code that will not scan. */
function Tally({ questId }: Readonly<{ questId: string }>) {
  const { t, language } = useI18n();
  const { eventId, practice, stations } = useOperator();
  const done = stations.data?.find((item) => item.questId === questId)?.doneToday;
  const byHand = useAbility()("award") && !practice;
  return (
    <View style={s.tally}>
      {done === undefined ? null : (
        <View accessible style={s.count}>
          <AppText variant="display" style={s.number}>
            {formatNumber(done, language)}
          </AppText>
          <AppText variant="label" muted style={s.caption}>
            {t("shift.todayYours")}
          </AppText>
        </View>
      )}
      {byHand ? (
        <View style={s.hand}>
          <OtherWay
            label={t("operator.award.title")}
            onPress={() => router.navigate(`/operator/${eventId}/award?quest=${questId}`)}
          />
        </View>
      ) : null}
    </View>
  );
}

function StationScanner({ station }: Readonly<{ station: PickedStation }>) {
  const { t, language } = useI18n();
  const { event, stations } = useOperator();
  const send = useStationSend(station);
  const others = stations.data ?? [];
  return (
    <ScanStage
      title={textIn(station.title, language)}
      choice={
        others.length < 2
          ? undefined
          : {
              label: t("shift.change"),
              list: (close) => <StationRows stations={others} onPicked={close} />,
            }
      }
      strip={<RehearsalStrip shown={isRehearsalStatus(event?.statusNow)} />}
      place={station.questId}
      send={send}
      unknown={t("operator.red.invalidCode")}
    >
      <Tally questId={station.questId} />
    </ScanStage>
  );
}

/** Nothing picked yet: the stations, and the scanner as soon as one is chosen. */
function PickStation() {
  const { t } = useI18n();
  const { eventId, stations } = useOperator();
  const none = stations.data?.length === 0;
  return (
    <Screen
      title={t(none ? "operator.scan" : "operator.pickStation")}
      back={`/operator/${eventId}`}
      scroll
      pull={stations}
    >
      <Loaded read={stations}>
        {(list) => (none ? <NoStations /> : <StationRows stations={list} />)}
      </Loaded>
    </Screen>
  );
}

/**
 * Station mode (FR-923): each player's My QR scanned here completes the picked quest for that player, one after another,
 * with no prompt. The same code held up is one scan (5 seconds here, 10 at the server). A removed operator leaves
 * operator mode at the first refused scan (FR-905).
 */
export default function StationScanScreen() {
  const { station } = useOperator();
  return station === null ? <PickStation /> : <StationScanner station={station} />;
}

const s = StyleSheet.create({
  tally: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 60 },
  count: { flex: 1 },
  number: { fontSize: 32, lineHeight: 40 },
  caption: { fontSize: 14, lineHeight: 20 },
  hand: { marginStart: "auto", flexShrink: 1 },
});
