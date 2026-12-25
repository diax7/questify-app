import { Dock, type Destination } from "#src/components/Dock.tsx";
import { AboveDock } from "#src/components/PageBody.tsx";
import { RAISED } from "#src/components/ScanButton.tsx";
import { Tabs, router, useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { useOperator } from "#src/operator/OperatorContext.tsx";

export { ScreenCrashed as ErrorBoundary } from "#src/gate/Crashed.tsx";

const TABS: readonly Destination[] = [
  { name: "index", title: "operator.home", icon: "op-dial" },
  { name: "desk", title: "operator.desk", icon: "op-desk" },
  { name: "scan", title: "operator.scan" },
  { name: "inbox", title: "operator.inbox", icon: "op-inbox" },
  { name: "tools", title: "operator.tools", icon: "op-tools" },
];

/** The Inbox badge: what waits, from the one shared poll (T-310), read again when the bar comes into focus. */
function useInboxBadge(): number | undefined {
  const { waiting, refreshWaiting } = useOperator();
  useFocusEffect(
    useCallback(() => {
      void refreshWaiting();
    }, [refreshWaiting]),
  );
  return waiting?.kind === "count" && waiting.total > 0 ? waiting.total : undefined;
}

/** The operator bar keeps its own routes, active station and pending inbox count (FR-920). */
export default function OperatorTabsLayout() {
  const { eventId, stations } = useOperator();
  const badge = useInboxBadge();
  const tabs = TABS.map((tab) => (tab.name === "inbox" ? { ...tab, badge } : tab));
  return (
    <Tabs
      initialRouteName="index"
      // Two actions must never share one place under the thumb: a page's last button ends above the raised Scan.
      screenLayout={({ children }) => <AboveDock raised={RAISED}>{children}</AboveDock>}
      screenOptions={{ headerShown: false }}
      tabBar={(props) => (
        <Dock
          {...props}
          tabs={tabs}
          scan="operator.scan"
          // `navigate`, here and in all of operator mode: two quick taps open one page, never two cameras.
          onScan={() => router.navigate(`/operator/${eventId}/station-scan`)}
          scanOff={stations.data?.length === 0}
        />
      )}
    />
  );
}
