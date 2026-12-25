import { DEFAULT_THEME, EXPEDITION as c, MESSAGES } from "@questify/shared";
import { router, usePathname, type ErrorBoundaryProps } from "expo-router";
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { Screen } from "#src/components/Screen.tsx";
import { StateView } from "#src/components/StateView.tsx";
import { tryAgain } from "#src/gate/try-again.ts";
import { isRtl, languageOfLayout } from "#src/i18n/language.ts";
import { layoutIsRtl, restartApp } from "#src/i18n/native.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { nativeTextStyles } from "#src/theme/theme.tsx";

type Props = Pick<ErrorBoundaryProps, "retry">;

/**
 * What a screen, or the frame around a group of screens, shows when drawing it failed. The rest of the app goes on: the
 * bar at the bottom still works when only one screen broke.
 */
export function ScreenCrashed({ retry }: Props) {
  const { t } = useI18n();
  const atHome = usePathname() === "/home";
  const home = () => {
    router.replace("/home");
    // A frame that also holds Home stays mounted, so it has to be drawn again too.
    void retry();
  };
  return (
    <Screen>
      <StateView
        alert
        pose="lost"
        title={t("state.failed")}
        action={{ label: t("common.retry"), onPress: () => tryAgain(retry, restartApp) }}
        second={atHome ? undefined : { label: t("nav.home"), onPress: home }}
      />
    </Screen>
  );
}

/**
 * The same page when the app's own frame broke. Language, theme and fonts live inside that frame, so nothing here may ask
 * for them: the words come straight from the list, in the language of the layout the app started with.
 */
export function AppCrashed({ retry }: Props) {
  const { height } = useWindowDimensions();
  const language = languageOfLayout(layoutIsRtl());
  const writingDirection = isRtl(language) ? "rtl" : "ltr";
  return (
    <View style={s.page}>
      <Art name="guide-lost" size={Math.round(Math.max(120, Math.min(210, height * 0.25)))} />
      <Text accessibilityRole="alert" style={[s.title, { writingDirection }]}>
        {MESSAGES["state.failed"][language]}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => tryAgain(retry, restartApp)}
        style={({ pressed }) => [s.button, pressed && s.pressed]}
      >
        <Text style={[s.label, { writingDirection }]}>{MESSAGES["common.retry"][language]}</Text>
      </Pressable>
    </View>
  );
}

const words = nativeTextStyles(DEFAULT_THEME);
const s = StyleSheet.create({
  page: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
    padding: 24,
    backgroundColor: c.paper,
  },
  title: { ...words.title, color: c.ink, textAlign: "center" },
  button: {
    width: "100%",
    maxWidth: 300,
    minHeight: c.target,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 15,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: c.pine,
    boxShadow: `0 3px 0 ${c.actionShadow}`,
  },
  pressed: { transform: [{ translateY: 2 }], boxShadow: "none" },
  label: { ...words.label, color: c.cream },
});
