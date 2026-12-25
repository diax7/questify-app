// First: the organizer's live phone puts its own storage, history and answers under everything below.
import { preview } from "#src/preview/start.ts";
import { sounds } from "#src/platform/sound.ts";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { DEFAULT_THEME } from "@questify/shared";
import { useCallback, useEffect, useState } from "react";
import { router, useGlobalSearchParams, useSegments } from "expo-router";
import { keyValueStore, setApiLanguage } from "#src/api/app-session.ts";
import { cardOpen } from "#src/auth/after-sign-in.ts";
import { PlayerProvider, usePlayer } from "#src/auth/player.tsx";
import { Connection } from "#src/gate/Connection.tsx";
import { ScreenCrashed } from "#src/gate/Crashed.tsx";
import { UpdateGate } from "#src/gate/UpdateGate.tsx";
import { AlertHost } from "#src/platform/AlertHost.tsx";
import { atLanding, consentStepDue } from "#src/marketing/marketing-flow.ts";
import { I18nProvider, useI18n } from "#src/i18n/provider.tsx";
import { prepareCameraDecoder } from "#src/platform/camera-decoder.ts";
import { PreviewHost } from "#src/preview/PreviewHost.tsx";
import { PushHost } from "#src/push/PushHost.tsx";
import { QuestifySyncProvider } from "#src/questify/QuestifySyncProvider.tsx";
import { FONT_FILES } from "#src/theme/fonts.ts";
import { ThemeProvider } from "#src/theme/theme.tsx";

/** A fault in the app's own frame shows its page; a fault in one screen stays in that screen, under the same bar. */
export { AppCrashed as ErrorBoundary } from "#src/gate/Crashed.tsx";
export const unstable_settings = { screenErrorBoundary: ScreenCrashed };

void SplashScreen.preventAutoHideAsync();
// In the browser the QR decoder's wasm is served from our own origin, never a CDN (ADR-245); nothing on a phone.
prepareCameraDecoder();

// Load shared icon glyphs alongside the text faces, before navigation can mount or interrupt a first icon load.
const fonts = { ...FONT_FILES, ...Ionicons.font };

export default function RootLayout() {
  useEffect(() => {
    void sounds.restore(keyValueStore);
  }, []);
  const [fontsReady, fontError] = useFonts(fonts);
  const [languageReady, setLanguageReady] = useState(false);
  const onLanguageReady = useCallback(() => setLanguageReady(true), []);

  // A font that fails to load must not keep the app on the splash screen: the system font is used instead.
  const ready = languageReady && (fontsReady || fontError !== null);
  useEffect(() => {
    if (ready) {
      void SplashScreen.hideAsync();
    }
  }, [ready]);

  return (
    <ThemeProvider theme={DEFAULT_THEME}>
      <I18nProvider onReady={onLanguageReady}>
        <StatusBar style="dark" />
        <PlayerProvider>
          <ApiLanguage />
          <Connection />
          <QuestifySyncProvider>
            {ready ? (
              <UpdateGate>
                <ReacceptGate />
                <ConsentGate />
                <Stack screenOptions={{ headerShown: false }}>
                  {/* The lantern of the splash screen stays where it is while the town appears around it. */}
                  <Stack.Screen name="intro" options={{ animation: "fade" }} />
                </Stack>
                <PushHost />
                <AlertHost />
                <PreviewHost phone={preview} />
              </UpdateGate>
            ) : null}
          </QuestifySyncProvider>
        </PlayerProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}

/** The API answers in the app's language. */
function ApiLanguage() {
  const { language } = useI18n();
  useEffect(() => setApiLanguage(language), [language]);
  return null;
}

/**
 * The one-time marketing step (FR-735, T-407b): offered when the player lands on Questify home or the launch screen,
 * never over a join, a sign-in or a game in progress, and never before a new terms or privacy version is accepted. The
 * run of the app that made the account does not ask, and an app that opens straight in a live event asks later.
 */
function ConsentGate() {
  const { state } = usePlayer();
  const segments = useSegments();
  const due =
    state.status === "signed_in" &&
    (state.me?.legal.toAccept.length ?? 0) === 0 &&
    consentStepDue(state.me);
  useEffect(() => {
    if (due && atLanding(segments)) {
      router.replace("/marketing-consent");
    }
  }, [due, segments]);
  return null;
}

/** A new terms or privacy version comes before anything else (FR-1705); a card that somebody came for opens after it. */
function ReacceptGate() {
  const { state } = usePlayer();
  const segments = useSegments();
  const params = useGlobalSearchParams();
  const due = state.status === "signed_in" && (state.me?.legal.toAccept.length ?? 0) > 0;
  useEffect(() => {
    if (due && segments[0] !== "reaccept") {
      router.replace({ pathname: "/reaccept", params: cardOpen(segments, params) });
    }
  }, [due, segments, params]);
  return null;
}
