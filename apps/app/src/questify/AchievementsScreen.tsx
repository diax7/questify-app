import { usePlayer } from "#src/auth/player.tsx";
import { Screen } from "#src/components/Screen.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { OwnAchievements, useAchievements } from "#src/questify/AchievementsSection.tsx";
import { ProfileGate } from "#src/questify/ProfileGate.tsx";
import { useQuestifySync } from "#src/questify/QuestifySyncProvider.tsx";

function Own() {
  const { t } = useI18n();
  const { version } = useQuestifySync();
  const read = useAchievements([version]);
  return (
    <Screen title={t("achievements.title")} back="/profile" scroll pull={read}>
      <OwnAchievements read={read} />
    </Screen>
  );
}

/** The achievements as a page of their own, opened from the profile; Journey shows the same beside the levels. */
export function AchievementsScreen() {
  const { t } = useI18n();
  const { state } = usePlayer();
  if (state.status === "signed_in") return <Own />;
  return (
    <Screen title={t("achievements.title")} back="/profile" scroll>
      <ProfileGate />
    </Screen>
  );
}
