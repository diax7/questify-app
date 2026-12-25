import { router, useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { Platform } from "react-native";
import { api, keyValueStore, takeFirstOpen } from "#src/api/app-session.ts";
import { usePlayer } from "#src/auth/player.tsx";
import { keptLaunchEvent } from "#src/event/kept-homes.ts";
import { chooseLaunchEvent, readMyEvents, readRecent, type Recent } from "#src/event/launch.ts";
import { startInstallJoin } from "#src/join/install-referrer.ts";
import { FirstLight } from "#src/onboarding/FirstLight.tsx";
import { firstStop, readIntroState } from "#src/onboarding/intro-state.ts";

/** Shorter than any other read: Questify home is a good place to be, so nobody waits long to learn of a better one. */
const ASK_LIMIT_MS = 4_000;

async function askedLaunchEvent(recent: Recent): Promise<string | null> {
  const answer = await api.session.request({
    method: "GET",
    path: "/v1/me/events",
    timeoutMs: ASK_LIMIT_MS,
  });
  const events = answer.kind === "ok" ? readMyEvents(answer.body) : undefined;
  return events === undefined ? null : chooseLaunchEvent(events, recent);
}

/** The event this phone knows is on opens at once; the server is asked only when the phone knows of none. */
async function normalRoute(stop: ReturnType<typeof firstStop>): Promise<string> {
  if (stop !== "events") return stop === "intro" ? "/intro" : "/home";
  const recent = await readRecent(keyValueStore);
  const kept = await keptLaunchEvent(keyValueStore, recent, Date.now());
  const chosen = kept ?? (await askedLaunchEvent(recent));
  return chosen === null ? "/home" : `/event/${chosen}`;
}

/** Consume the install only after the focus check, so a replayed effect cannot lose the link. */
function launch(signedOut: boolean): () => void {
  let current = true;
  let cancelJoin: (() => void) | undefined;
  void (async () => {
    const intro = await readIntroState(keyValueStore);
    if (!current) return;
    if (takeFirstOpen() && signedOut && intro === "fresh" && Platform.OS === "android") {
      cancelJoin = startInstallJoin((route) => router.replace(route));
      return;
    }
    const route = await normalRoute(firstStop(intro, signedOut));
    if (current) router.replace(route);
  })();
  return () => {
    current = false;
    cancelJoin?.();
  };
}

/**
 * A join card from Play (FR-113) precedes the first intro (FR-1798). Later launches open the
 * player's most recent live event on this phone (FR-624, FR-1610) or Questify home.
 */
export default function LaunchScreen() {
  const { state } = usePlayer();
  useFocusEffect(
    useCallback(() => {
      if (state.status === "loading") return;
      return launch(state.status === "signed_out");
    }, [state.status]),
  );
  return <FirstLight />;
}
