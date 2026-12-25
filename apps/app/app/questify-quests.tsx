import { PlatformProvider } from "#src/home/PlatformNotices.tsx";
import { QuestifyQuestsScreen } from "#src/questify/QuestifyQuestsScreen.tsx";

/** The Questify quests: always-on and seasonal, with the player's progress. */
export default function QuestifyQuestsRoute() {
  return (
    <PlatformProvider>
      <QuestifyQuestsScreen />
    </PlatformProvider>
  );
}
