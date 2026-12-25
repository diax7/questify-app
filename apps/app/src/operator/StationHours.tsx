import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c } from "@questify/shared";
import { StyleSheet, View } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { whenText } from "#src/event/when.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { useOperator } from "#src/operator/OperatorContext.tsx";
import { hoursNow, type Hours } from "#src/operator/station.ts";

/** Beside an hourglass: from when or until when a scan counts at a station. Nothing at one that is always open. */
export function StationHours({ station }: Readonly<{ station: Hours }>) {
  const { t, language } = useI18n();
  const { event, stations } = useOperator();
  const now = Date.now() + stations.aheadMs;
  const says = hoursNow(station, now);
  if (says === null) return null;
  const zone = event?.timezone ?? "Asia/Riyadh";
  const time = says.key === "town.ended" ? "" : whenText(says.at, now, zone, language);
  return (
    <View style={s.line}>
      <Ionicons name="hourglass-outline" size={16} color={c.shade} aria-hidden />
      <AppText style={s.words}>{t(says.key, { time })}</AppText>
    </View>
  );
}

const s = StyleSheet.create({
  line: { flexDirection: "row", alignItems: "center", gap: 4 },
  words: { flexShrink: 1, fontSize: 16, lineHeight: 24 },
});
