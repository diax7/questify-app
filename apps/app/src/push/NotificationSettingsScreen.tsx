import { PUSH_TOPICS, type MessageKey, type OwnPushTopics, type PushTopic } from "@questify/shared";
import { useEffect, useState } from "react";
import { Linking } from "react-native";
import { api } from "#src/api/app-session.ts";
import { usePlayer } from "#src/auth/player.tsx";
import { Section } from "#src/components/Card.tsx";
import { Alarm, Button } from "#src/components/Controls.tsx";
import { Loaded } from "#src/components/Loaded.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { Screen } from "#src/components/Screen.tsx";
import { RowSwitch } from "#src/components/SwitchRow.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { OffersSection } from "#src/marketing/OffersSection.tsx";
import { fetchTopics, saveTopics } from "#src/push/push-api.ts";
import { TOPIC_TEXT, withTopic } from "#src/push/topics.ts";
import { usePhonePush, type PhonePush } from "#src/push/use-permission.ts";
import { ProfileGate } from "#src/questify/ProfileGate.tsx";
import { useRead } from "#src/questify/use-read.ts";

const STATUS: Readonly<Record<Exclude<PhonePush, "loading">, MessageKey>> = {
  granted: "pushSettings.on",
  undetermined: "pushSettings.off",
  denied: "pushSettings.off",
  unavailable: "pushSettings.unavailable",
};

/**
 * Whether this phone shows pushes (FR-1105), in a part of its own: what is chosen below belongs to the account and holds
 * on every device. A refused permission blocks nothing: the center still holds every message, and the topics below stay
 * usable (they apply when push is on). No nagging: the only way to change it is the button here.
 */
function PhoneStatus() {
  const { t } = useI18n();
  const { state, ask } = usePhonePush();
  if (state === "loading") return null;
  const on = state === "granted";
  return (
    <Section title={t("me.onThisDevice")}>
      <Rows>
        <Row
          icon={on ? "notifications-outline" : "notifications-off-outline"}
          title={t(STATUS[state])}
        />
      </Rows>
      {on || state === "unavailable" ? null : (
        <Button
          label={t(state === "denied" ? "pushSettings.openPhone" : "pushSettings.ask")}
          onPress={state === "denied" ? () => void Linking.openSettings() : ask}
        />
      )}
    </Section>
  );
}

/** The four topics, each saved the moment its switch moves; a failed save puts the switch back where the server had it. */
function useTopicSave(fresh: OwnPushTopics | null) {
  const [saved, setSaved] = useState<OwnPushTopics | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // A fresher read (the screen gained focus again) replaces what an earlier save here left.
  useEffect(() => setSaved(null), [fresh]);
  const current = saved ?? fresh;
  const change = async (topic: PushTopic, on: boolean) => {
    if (busy || current === null) return;
    setBusy(true);
    setFailed(false);
    setSaved(withTopic(current, topic, on));
    const answer = await saveTopics(api.session, { [topic]: on });
    setSaved(answer ?? current);
    setFailed(answer === null);
    setBusy(false);
  };
  return { current, busy, failed, change };
}

/** The topic switches (FR-1115): a muted topic stops the push and keeps the message in the center. */
function TopicSwitches() {
  const { t } = useI18n();
  const read = useRead(() => fetchTopics(api.session), []);
  const { current, busy, failed, change } = useTopicSave(read.data);
  return (
    <Section
      title={t("pushTopics.title")}
      info={`${t("pushTopics.intro")}\n${t("pushTopics.always")}`}
    >
      <Loaded read={{ ...read, data: current }} rows={PUSH_TOPICS.length} size="section">
        {(topics) => (
          <Rows>
            {PUSH_TOPICS.map((topic) => (
              <Row
                key={topic}
                title={t(TOPIC_TEXT[topic].title)}
                info={t(TOPIC_TEXT[topic].about)}
                end={
                  <RowSwitch
                    label={t(TOPIC_TEXT[topic].title)}
                    on={topics[topic]}
                    disabled={busy}
                    onChange={(on) => void change(topic, on)}
                  />
                }
              />
            ))}
          </Rows>
        )}
      </Loaded>
      {failed ? <Alarm text={t("marketing.failed")} /> : null}
    </Section>
  );
}

/**
 * Settings → Offers and notifications (FR-736, FR-1105, FR-1114, FR-1115): this phone's push status, the four topics
 * and the promotional channels.
 */
export function NotificationSettingsScreen() {
  const { t } = useI18n();
  const { state } = usePlayer();
  return (
    <Screen title={t("marketing.settingsTitle")} back="/settings/account" scroll>
      {state.status === "signed_in" ? (
        <>
          <PhoneStatus />
          <TopicSwitches />
          <OffersSection />
        </>
      ) : (
        <ProfileGate />
      )}
    </Screen>
  );
}
