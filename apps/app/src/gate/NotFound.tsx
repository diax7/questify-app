import { router } from "expo-router";
import { Screen } from "#src/components/Screen.tsx";
import { StateView } from "#src/components/StateView.tsx";
import { useI18n } from "#src/i18n/provider.tsx";

/** An address that leads nowhere: an old link, or one that was typed wrong. */
export function NotFoundScreen() {
  const { t } = useI18n();
  return (
    <Screen>
      <StateView
        alert
        pose="lost"
        title={t("me.notFound")}
        action={{ label: t("nav.home"), onPress: () => router.replace("/home") }}
      />
    </Screen>
  );
}
