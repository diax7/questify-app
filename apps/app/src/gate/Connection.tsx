import { useEffect } from "react";
import { AccessibilityInfo, Platform, StyleSheet, View } from "react-native";
import { api } from "#src/api/app-session.ts";
import { reach } from "#src/api/reach.ts";
import { useSignal } from "#src/api/signal.ts";
import { watchWayBack } from "#src/api/way-back.ts";
import { Art } from "#src/art/Art.tsx";
import type { ArtName } from "#src/art/registry.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { platform } from "#src/platform/current.ts";
import { front } from "#src/platform/front.ts";
import { onNetwork } from "#src/platform/network.ts";

/** The smallest answer the server gives anybody, and one it never lets a browser answer from its own copy. */
const ask = () => api.client.request({ method: "GET", path: "/v1/translations", timeoutMs: 5_000 });

/**
 * What a page without a connection shows (`StateView`). A browser could not fetch these pictures any more by then, so it has
 * them from the start; on a phone every picture lies in the app.
 */
const AHEAD: readonly ArtName[] = platform === "web" ? ["guide-offline", "lids-offline"] : [];

/** Once for the whole app: looks for the way back while the connection is lost. Nothing of it is seen (`SignalStrip` shows it). */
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
  if (AHEAD.length === 0) return null;
  return (
    <View aria-hidden style={s.unseen}>
      {AHEAD.map((name) => (
        <Art key={name} name={name} size={1} />
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  unseen: { position: "absolute", width: 0, height: 0, overflow: "hidden", opacity: 0 },
});
