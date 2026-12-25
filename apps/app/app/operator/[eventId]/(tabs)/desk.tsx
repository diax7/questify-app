import { formatTimeWindow } from "@questify/shared";
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Card } from "#src/components/Card.tsx";
import { Button } from "#src/components/Controls.tsx";
import { Loaded } from "#src/components/Loaded.tsx";
import { RehearsalStrip } from "#src/components/RehearsalStrip.tsx";
import { Screen } from "#src/components/Screen.tsx";
import { StateView } from "#src/components/StateView.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { isRehearsalStatus } from "#src/event/rehearsal.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { deskStateKey, type DeskInfo } from "#src/operator/desk.ts";
import { useAbility, useOperator } from "#src/operator/OperatorContext.tsx";
import { PracticeLocked } from "#src/operator/Practice.tsx";
import { useDeskList } from "#src/operator/use-desk-list.ts";
import { useDesk } from "#src/operator/use-desk.ts";
import { WaitingPrizes } from "#src/operator/WaitingPrizes.tsx";

/** Where the desk stands, when it is open, and whether it is open now (FR-1716). */
function DeskCard({ desk }: Readonly<{ desk: DeskInfo }>) {
  const { t, language } = useI18n();
  const { event } = useOperator();
  const place = desk.location === null ? "" : textIn(desk.location, language);
  const named = place === "" && event !== undefined ? textIn(event.name, language) : place;
  const open = desk.state === "open";
  return (
    <Card style={s.card}>
      <Art name="op-desk" size={72} />
      <View style={s.words}>
        <AppText variant="title" style={s.place}>
          {named}
        </AppText>
        {(desk.hours ?? []).map(({ opensAt, closesAt }) => (
          <AppText key={opensAt} muted>
            {formatTimeWindow(new Date(opensAt), new Date(closesAt), desk.timeZone, language)}
          </AppText>
        ))}
        <Tag
          tone={open ? "good" : "bad"}
          label={t(desk.state === "closed" ? "shop.deskClosed" : deskStateKey(desk))}
        />
      </View>
    </Card>
  );
}

/** The two ways to a player, under the thumb and well clear of the bar's own Scan, which is for a station. */
function Ways() {
  const { t } = useI18n();
  const { eventId } = useOperator();
  const work = `/operator/${eventId}/desk-scan` as const;
  return (
    <View style={s.ways}>
      <Button tall={64} label={t("crew.scanPlayer")} onPress={() => router.navigate(work)} />
      <Button
        kind="quiet"
        tall={56}
        label={t("shift.search")}
        onPress={() => router.navigate(`${work}?find=1`)}
      />
    </View>
  );
}

function Desk() {
  const { t } = useI18n();
  const { event } = useOperator();
  const allowed = useAbility()("hand_over");
  const desk = useDesk();
  const list = useDeskList(allowed);
  const pull = () => {
    desk.pull();
    list.pull();
  };
  return (
    <Screen
      title={t("operator.desk")}
      strip={<RehearsalStrip shown={isRehearsalStatus(event?.statusNow)} />}
      scroll
      pull={allowed ? { pulling: desk.pulling || list.pulling, pull } : undefined}
      footer={allowed ? <Ways /> : undefined}
    >
      {allowed ? (
        <Loaded read={desk} rows={1} size="section">
          {(info) => (
            <>
              <DeskCard desk={info} />
              <WaitingPrizes list={list} />
            </>
          )}
        </Loaded>
      ) : (
        <StateView art="op-desk" title={t("operator.desk.abilityOff")} />
      )}
    </Screen>
  );
}

/** The prize desk (T-206): what waits, and one tap to the camera. Locked in practice mode (ADR-250): it writes for real. */
export default function DeskTab() {
  return (
    <PracticeLocked title="operator.desk">
      <Desk />
    </PracticeLocked>
  );
}

const s = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "center", gap: 14 },
  words: { flex: 1, gap: 4 },
  place: { fontSize: 19, lineHeight: 28 },
  ways: { gap: 10, paddingBottom: 6 },
});
