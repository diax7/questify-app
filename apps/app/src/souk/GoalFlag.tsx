import { useI18n } from "#src/i18n/provider.tsx";
import { Pill } from "#src/souk/Pill.tsx";

/** The flag on a prize that makes it the player's goal, or no longer, with the word for it: the sign of the goal's card. */
export function GoalFlag({
  pinned,
  onPress,
}: Readonly<{
  pinned: boolean;
  /** Undefined while a call runs. */
  onPress: (() => void) | undefined;
}>) {
  const { t } = useI18n();
  return (
    <Pill
      raised
      icon={pinned ? "flag" : "flag-outline"}
      label={t(pinned ? "souk.goal" : "goal.pin")}
      selected={pinned}
      onPress={onPress}
    />
  );
}
