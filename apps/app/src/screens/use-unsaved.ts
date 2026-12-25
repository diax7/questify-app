import { useNavigation } from "expo-router";
import { usePreventRemove } from "expo-router/react-navigation";
import { useI18n } from "#src/i18n/provider.tsx";
import { showAlert } from "#src/platform/alert.ts";

/**
 * Whoever leaves with an unsaved change is asked once, however they leave: the button, Android's Back or a swipe, which an
 * iPhone holds back until the answer is there. `asked` hears of the question, so that whoever stays finds Save on the page.
 */
export function useUnsaved(changed: boolean, asked?: () => void): void {
  const { t } = useI18n();
  const navigation = useNavigation();
  usePreventRemove(changed, ({ data }) => {
    asked?.();
    showAlert(t("setup.unsaved.title"), undefined, [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("setup.unsaved.confirm"),
        style: "destructive",
        onPress: () => navigation.dispatch(data.action),
      },
    ]);
  });
}
