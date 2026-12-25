import { MESSAGES, type LocalizedText } from "@questify/shared";
import Constants from "expo-constants";
import { useState } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { IDEA_ART } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Problem } from "#src/components/Controls.tsx";
import { Row, Rows, type LineIcon } from "#src/components/Row.tsx";
import { Screen } from "#src/components/Screen.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { ABOUT_PAGES, webPageUrl, type WebPage } from "#src/legal/web-pages.ts";

const ICONS: Readonly<Record<WebPage, LineIcon>> = {
  privacy_policy: "shield-checkmark-outline",
  terms_of_use: "document-text-outline",
  community_guidelines: "people-outline",
  contact: "mail-outline",
  "delete-account": "trash-outline",
};

/**
 * Profile → About and privacy (FR-1707, Q-769; Apple 5.1.1(i)): the privacy policy, terms, community guidelines, the
 * contact page and the web deletion page, red and by itself as on the account page, each opened on the web in the app's
 * language; and which version this is.
 */
export function AboutScreen() {
  const { t, language } = useI18n();
  const [problem, setProblem] = useState<LocalizedText | null>(null);
  const open = (page: WebPage) => {
    setProblem(null);
    Linking.openURL(webPageUrl(language, page)).catch(() =>
      setProblem(MESSAGES["home.link.failed"]),
    );
  };
  const version = Constants.expoConfig?.version;
  return (
    <Screen title={t("about.title")} back="/profile" scroll>
      <View style={s.mark}>
        <Art name={IDEA_ART.questify} size={96} />
        {version === undefined ? null : <AppText muted>{t("me.version", { version })}</AppText>}
      </View>
      <Rows>
        {ABOUT_PAGES.map(({ page, label }) => (
          <Row key={page} icon={ICONS[page]} title={t(label)} onPress={() => open(page)} />
        ))}
      </Rows>
      <Rows>
        <Row
          danger
          icon={ICONS["delete-account"]}
          title={t("about.deletionPage")}
          onPress={() => open("delete-account")}
        />
      </Rows>
      <Problem problem={problem} />
    </Screen>
  );
}

const s = StyleSheet.create({ mark: { alignItems: "center", gap: 8, paddingVertical: 12 } });
