import { useEffect } from "react";
import { AccessibilityInfo, Platform } from "react-native";
import { api } from "#src/api/app-session.ts";
import { reach } from "#src/api/reach.ts";
import { useSignal } from "#src/api/signal.ts";
import { watchWayBack } from "#src/api/way-back.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { front } from "#src/platform/front.ts";
import { onNetwork } from "#src/platform/network.ts";

/** The smallest answer the server gives anybody, and one it never lets a browser answer from its own copy. */
const ask = () => api.client.request({ method: "GET", path: "/v1/translations", timeoutMs: 5_000 });

/** Once for the whole app: looks for the way back while the connection is lost. It draws nothing (`SignalStrip` does). */
export function Connection() {
  const { t } = useI18n();
  const signal = useSignal();
  useEffect(() => watchWayBack({ reach, ask, front, onNetwork }), []);
  useEffect(() => {
    // An iPhone has no live regions, so the strip's words are told to its screen reader here.
    if (Platform.OS !== "ios" || signal === undefined) return;
    AccessibilityInfo.announceForAccessibility(
      t(signal === "lost" ? "state.offline" : "me.online"),
    );
    // `t` changes when an event's words load, which is no news about the connection.
  }, [signal]);
  return null;
}
