import { router } from "expo-router";
import { useState } from "react";
import { api, keyValueStore } from "#src/api/app-session.ts";
import { forget } from "#src/event/launch.ts";
import { leaveEvent } from "#src/event/leave.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { showAlert } from "#src/platform/alert.ts";

/**
 * "Leave this event": one question that says what stops and what comes back, then Questify's home. The phone forgets the
 * event only once the server has said yes, so a press without a connection changes nothing.
 */
export function useLeave(eventId: string, event: string) {
  const { t, language } = useI18n();
  const [leaving, setLeaving] = useState(false);
  const leave = async () => {
    setLeaving(true);
    const outcome = await leaveEvent(api.session, eventId);
    setLeaving(false);
    if (outcome.kind === "left") {
      await forget(keyValueStore, eventId);
      router.replace("/home");
      return;
    }
    const why = outcome.kind === "refused" ? outcome.message[language] : undefined;
    showAlert(t("me.leaveFailed"), why, [
      { text: t("common.cancel"), style: "cancel" },
      ...(outcome.kind === "failed"
        ? [{ text: t("common.retry"), onPress: () => void leave() }]
        : []),
    ]);
  };
  const ask = () =>
    showAlert(t("me.leaveTitle", { event }), t("me.leaveBody"), [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("me.leave"), style: "destructive", onPress: () => void leave() },
    ]);
  return { leaving, ask };
}
