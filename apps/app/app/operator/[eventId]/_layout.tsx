import type { MessageKey } from "@questify/shared";
import { Redirect, Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Screen } from "#src/components/Screen.tsx";
import { AtWork, Failed } from "#src/components/StateView.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { ListSkeleton } from "#src/motion/Skeleton.tsx";
import { Coming } from "#src/operator/Coming.tsx";
import { startWork } from "#src/operator/feel.ts";
import { OperatorProvider, useOperator } from "#src/operator/OperatorContext.tsx";
import { capabilities } from "#src/platform/current.ts";

export { ScreenCrashed as ErrorBoundary } from "#src/gate/Crashed.tsx";

/** What a page over the tabs calls itself, for someone who opened it from a push or a link and still waits. */
const TITLES: Readonly<Record<string, MessageKey>> = {
  award: "operator.award.title",
  "desk-scan": "operator.desk",
  "my-devices": "operator.devices.mine",
  "nfc-write": "operator.nfc.write",
  "pair-device": "operator.devices.pair",
  review: "operators.ability.review",
  "rotating-qr": "operator.rotating",
  "session-door": "door.title",
  "station-scan": "operator.scan",
  "ticket/[ticketId]": "operator.ticket.title",
};

/** No working tool before this person is known to work here: from the server, or from this phone's own copy. */
function Gate({ page, children }: Readonly<{ page: string; children: ReactNode }>) {
  const { event, failed, refresh } = useOperator();
  const { t } = useI18n();
  if (event !== undefined) return children;
  const title = TITLES[page];
  const coming = title === undefined ? <ListSkeleton rows={3} /> : <Coming />;
  return (
    <Screen title={t(title ?? "operator.mode")} back="/home">
      {failed ? <Failed onRetry={refresh} /> : <View style={s.coming}>{coming}</View>}
    </Screen>
  );
}

/** The pages over the tabs, each behind the gate. The answers of a scan are heard while this mode is looked at (R15). */
function Shift() {
  useFocusEffect(useCallback(() => startWork(), []));
  return (
    <Stack
      screenOptions={{ headerShown: false }}
      screenLayout={({ children, route }) => <Gate page={route.name}>{children}</Gate>}
    />
  );
}

/** Operator mode in one event (FR-907): its own tabs, with the scanners and the tools over them (T-205). */
export default function OperatorLayout() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  // Staff work is done on a phone: in the browser every operator screen leads back to Home (T-803).
  if (!capabilities.operatorTools) {
    return <Redirect href="/home" />;
  }
  return (
    <OperatorProvider key={eventId} eventId={eventId}>
      <AtWork>
        <Shift />
      </AtWork>
    </OperatorProvider>
  );
}

const s = StyleSheet.create({ coming: { flex: 1 } });
