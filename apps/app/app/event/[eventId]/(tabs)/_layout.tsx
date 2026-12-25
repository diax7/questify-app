import { eventDock, type EventDockItem, type MessageKey } from "@questify/shared";
import { Tabs, router } from "expo-router";
import { TAB_ART } from "#src/art/meaning.ts";
import type { ArtName } from "#src/art/registry.ts";
import { Dock, type BarProps, type Destination } from "#src/components/Dock.tsx";
import { AboveDock } from "#src/components/PageBody.tsx";
import { useEvent } from "#src/event/EventContext.tsx";
import { LiveProvider } from "#src/event/LiveContext.tsx";
import { LivePolls } from "#src/event/LivePolls.tsx";

export { ScreenCrashed as ErrorBoundary } from "#src/gate/Crashed.tsx";

const pages = {
  index: ["nav.home", TAB_ART.event],
  quests: ["nav.quests", TAB_ART.quests],
  map: ["nav.map", TAB_ART.map],
  rewards: ["nav.rewards", TAB_ART.rewards],
} as const satisfies Record<Exclude<EventDockItem, "scan">, readonly [MessageKey, ArtName]>;

function destination(tab: EventDockItem): Destination {
  if (tab === "scan") return { name: "scan", title: "nav.scan" };
  const [title, icon] = pages[tab];
  return { name: tab === "map" ? "venue" : tab, icon, title };
}
function EventBar(props: BarProps) {
  const { eventId, layout, featureOn } = useEvent();
  return (
    <Dock
      {...props}
      tabs={eventDock(featureOn, layout.bar).map(destination)}
      scan="nav.scan"
      onScan={() => router.push(`/event/${eventId}/scan-quest`)}
    />
  );
}
export default function EventTabsLayout() {
  return (
    <LiveProvider>
      <Tabs
        initialRouteName="index"
        screenLayout={({ children }) => <AboveDock>{children}</AboveDock>}
        screenOptions={{ headerShown: false }}
        tabBar={(props) => <EventBar {...props} />}
      />
      <LivePolls />
    </LiveProvider>
  );
}
