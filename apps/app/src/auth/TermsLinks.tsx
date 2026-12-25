import { Linking, StyleSheet, View } from "react-native";
import type { Terms } from "#src/auth/use-terms.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Button } from "#src/components/Controls.tsx";
import { useRetry } from "#src/components/use-retry.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { webPageUrl, type WebPage } from "#src/legal/web-pages.ts";
import { showAlert } from "#src/platform/alert.ts";

/** The two documents a person accepts, right above the button that accepts them (FR-1705). */
export function TermsLinks() {
  const { t, language } = useI18n();
  const open = (id: WebPage) =>
    void Linking.openURL(webPageUrl(language, id)).catch(() => showAlert(t("home.link.failed")));
  return (
    <View style={s.links}>
      <Button kind="text" label={t("signIn.terms")} onPress={() => open("terms_of_use")} />
      <AppText muted aria-hidden>
        ·
      </AppText>
      <Button kind="text" label={t("signIn.privacy")} onPress={() => open("privacy_policy")} />
    </View>
  );
}

/**
 * In the place of the button that accepts, while the terms could not be read: nobody accepts what is not there. It reads
 * them again, and does so by itself as soon as the connection is back.
 */
export function TermsAgain({ read }: Pick<Terms, "read">) {
  const { t } = useI18n();
  const { lost, waits, retry } = useRetry(read, false);
  return (
    <>
      {/* Without a connection the strip above the page says so already. */}
      {lost ? null : (
        <AppText muted accessibilityRole="alert" style={s.centre}>
          {t("state.failed")}
        </AppText>
      )}
      <Button label={t("common.retry")} busy={waits} onPress={() => void retry()} />
    </>
  );
}

const s = StyleSheet.create({
  centre: { textAlign: "center" },
  links: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    columnGap: 6,
    marginBottom: -4,
  },
});
