import { formatNumber } from "@questify/shared";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { questArt } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Card } from "#src/components/Card.tsx";
import { Button } from "#src/components/Controls.tsx";
import { Sheet } from "#src/components/Sheet.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { Figure, type Amount } from "#src/operator/Figure.tsx";
import type { StationToday } from "#src/operator/operator-api.ts";
import { useOperator, type PickedStation } from "#src/operator/OperatorContext.tsx";
import { StationHours } from "#src/operator/StationHours.tsx";
import { StationRows } from "#src/operator/StationRows.tsx";
import type { Read } from "#src/questify/use-read.ts";

/** Where this operator stands, with the event's name over it and its hours below. Home draws it anew every half minute. */
function Heading({ station }: Readonly<{ station: PickedStation }>) {
  const { language } = useI18n();
  const { event, stations } = useOperator();
  const here = stations.data?.find((item) => item.questId === station.questId);
  return (
    <View style={s.heading}>
      <Art name={questArt(here?.challenge === true ? "challenge" : "scan_qr").icon} size={60} />
      <View style={s.words}>
        {event === undefined ? null : (
          <AppText variant="label" muted numberOfLines={1} style={s.event}>
            {textIn(event.name, language)}
          </AppText>
        )}
        <AppText variant="title" accessibilityRole="header" numberOfLines={2} style={s.station}>
          {textIn(station.title, language)}
        </AppText>
        {here === undefined ? null : <StationHours station={here} />}
      </View>
    </View>
  );
}

/** My station today (FR-928): what everyone did here today and in the last hour, and what waits in the Inbox. */
function Figures({ today }: Readonly<{ today: Read<StationToday> }>) {
  const { t, language } = useI18n();
  const { eventId, waiting } = useOperator();
  const known = (count: number | undefined): Amount =>
    count ?? (today.failed ? "unknown" : "reading");
  return (
    <View style={s.figures}>
      <Figure value={known(today.data?.today)} name={t("shift.today")} />
      <Figure value={known(today.data?.lastHour)} name={t("shift.lastHour")} />
      {waiting?.kind === "count" ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("operator.stationToday.waiting", {
            count: formatNumber(waiting.total, language),
          })}
          onPress={() => router.navigate(`/operator/${eventId}/inbox`)}
          style={({ pressed }) => [s.words, pressed && s.pressed]}
        >
          <Figure value={waiting.total} name={t("crew.waiting")} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** The one card of Home: the station, its day, and the way to the camera. */
export function StationCard({
  station,
  today,
}: Readonly<{ station: PickedStation; today: Read<StationToday> }>) {
  const { t } = useI18n();
  const { eventId, stations } = useOperator();
  const [picking, setPicking] = useState(false);
  const all = stations.data ?? [];
  return (
    <Card>
      <Heading station={station} />
      <Figures today={today} />
      <Button
        label={t("shift.start")}
        onPress={() => router.navigate(`/operator/${eventId}/station-scan`)}
      />
      {all.length < 2 ? null : (
        <Button kind="quiet" label={t("shift.change")} onPress={() => setPicking(true)} />
      )}
      <Sheet visible={picking} title={t("shift.change")} onClose={() => setPicking(false)}>
        <StationRows stations={all} onPicked={() => setPicking(false)} />
      </Sheet>
    </Card>
  );
}

const s = StyleSheet.create({
  heading: { flexDirection: "row", alignItems: "center", gap: 14 },
  words: { flex: 1 },
  event: { fontSize: 14, lineHeight: 21 },
  station: { fontSize: 22, lineHeight: 32 },
  figures: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingVertical: 4 },
  pressed: { opacity: 0.6 },
});
