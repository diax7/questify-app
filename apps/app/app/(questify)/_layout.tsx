import { Tabs, router } from "expo-router";
import { usePlayer } from "#src/auth/player.tsx";
import { Dock, type BarProps } from "#src/components/Dock.tsx";
import { AboveDock } from "#src/components/PageBody.tsx";
import { PlatformProvider } from "#src/home/PlatformNotices.tsx";
import { questifyTabs } from "#src/questify/tabs.ts";

export { ScreenCrashed as ErrorBoundary } from "#src/gate/Crashed.tsx";

/** The join scanner returns to the selected Questify tab. Keep the saved lobby order (FR-830). */
function QuestifyBar(props: BarProps) {
  const { state } = usePlayer();
  return (
    <Dock
      {...props}
      tabs={questifyTabs(state)}
      scan="nav.scan"
      onScan={() => router.push("/join-scan")}
    />
  );
}

export default function QuestifyTabsLayout() {
  return (
    <PlatformProvider>
      <Tabs
        initialRouteName="home"
        screenLayout={({ children }) => <AboveDock>{children}</AboveDock>}
        screenOptions={{ headerShown: false }}
        tabBar={(props) => <QuestifyBar {...props} />}
      />
    </PlatformProvider>
  );
}
