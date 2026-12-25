import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c, MESSAGES, type LocalizedText } from "@questify/shared";
import { Redirect, router, useIsFocused, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { api } from "#src/api/app-session.ts";
import { randomUuid } from "#src/api/uuid.ts";
import { usePlayer } from "#src/auth/player.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Arrival } from "#src/components/Arrival.tsx";
import { Card } from "#src/components/Card.tsx";
import { Button, Problem } from "#src/components/Controls.tsx";
import { Failed, StateView } from "#src/components/StateView.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { useSceneRoom } from "#src/components/arrival-room.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { EventCardBones } from "#src/join/EventCard.tsx";
import { GateScene } from "#src/join/GateScene.tsx";
import { Enter } from "#src/motion/Enter.tsx";
import type { Refused } from "#src/operator/answers.ts";
import { claimInvite, previewInvite, type InvitePreview } from "#src/operator/operator-api.ts";
import { capabilities } from "#src/platform/current.ts";

type Invited = Readonly<{ kind: "invited"; event: InvitePreview["event"] }>;
type Declined = Readonly<{ kind: "refused"; code: string; words: LocalizedText | null }>;
type Step = Invited | Declined | Readonly<{ kind: "loading" | "failed" }>;

const declined = ({ code, message }: Refused): Declined => ({
  kind: "refused",
  code,
  words: message,
});

/** Why nobody can use an invitation any more. */
const OVER: readonly string[] = ["invite_not_found", "invite_used", "invite_expired"];

/** What the server says about the invitation. One that is there stays when reading it once more does not get through. */
function stepOf(before: Step, answer: Awaited<ReturnType<typeof previewInvite>>): Step {
  switch (answer.kind) {
    case "preview":
      return { kind: "invited", event: answer.preview.event };
    case "refused":
      return declined(answer);
    case "network":
      return before.kind === "invited" ? before : { kind: "failed" };
    // The sign-in opens over this one.
    case "signed_out":
      return { kind: "loading" };
  }
}

/** The invitation and the answer to it. It belongs to a person, so a guest signs in first and comes back to it. */
function useInvitation(token: string) {
  const { state } = usePlayer();
  const focused = useIsFocused();
  const [step, setStep] = useState<Step>({ kind: "loading" });
  const [problem, setProblem] = useState<LocalizedText | null>(null);
  const [busy, setBusy] = useState(false);
  // The same for every try: an answer that was lost on its way has not used the invitation up.
  const [key] = useState(randomUuid);

  const guest = focused && state.status === "signed_out";
  useEffect(() => {
    if (guest) router.replace({ pathname: "/sign-in", params: { invite: token } });
  }, [guest, token]);
  const read = useCallback(async () => {
    const answer = await previewInvite(api.session, token);
    setStep((before) => stepOf(before, answer));
  }, [token]);
  // Also when the person comes back with the email the invitation was sent to.
  const here = focused && state.status === "signed_in";
  useEffect(() => {
    if (here) void read();
  }, [here, read]);

  const accept = async () => {
    setBusy(true);
    setProblem(null);
    const answer = await claimInvite(api.session, token, key);
    if (answer.kind === "claimed") {
      router.replace(`/operator/${answer.eventId}`);
      return;
    }
    setBusy(false);
    if (answer.kind === "refused") setStep(declined(answer));
    else if (answer.kind === "network") setProblem(MESSAGES["join.network"]);
  };
  return { step, problem, busy, read, accept: () => void accept() };
}

/** What the person says yes to, and what the organizer sees of them. */
function Offer({ event }: Invited) {
  const { t, language } = useI18n();
  return (
    <>
      <Enter style={s.head}>
        <View style={s.tag}>
          <Tag tone="good" icon="shield-checkmark-outline" label={t("operator.badge")} />
        </View>
        <AppText
          accessibilityRole="header"
          variant="display"
          maxFontSizeMultiplier={1.4}
          style={s.title}
        >
          {t("operator.claimTitle", { event: textIn(event.name, language) })}
        </AppText>
      </Enter>
      <Card tone="plain" style={s.notice}>
        <Ionicons name="eye-outline" size={21} color={c.leather} aria-hidden />
        <AppText style={s.words}>{t("operator.claimBody")}</AppText>
      </Card>
    </>
  );
}

/** An invitation that does not take this person: where it was sent to another email, they can add that one. */
function Refusal({ code, words }: Declined) {
  const { t, language } = useI18n();
  const otherEmail = code === "invite_email_mismatch";
  const over = OVER.includes(code);
  const home = { label: t("eventHome.backHome"), onPress: () => router.replace("/home") };
  const email = {
    label: t("account.addEmail"),
    onPress: () => router.push({ pathname: "/account", params: { channel: "email" } }),
  };
  return (
    <StateView
      alert
      pose={over ? undefined : "guard"}
      art={over ? "invitation-void" : undefined}
      title={words?.[language] ?? t("error.generic")}
      action={otherEmail ? email : home}
      second={otherEmail ? home : undefined}
    />
  );
}

/** FR-903: the invitation of a person to an event's team. It asks before anything is used up; "Not now" leaves it open. */
function StaffInviteScreen() {
  const { t } = useI18n();
  const { token } = useLocalSearchParams<{ token: string }>();
  const { step, problem, busy, read, accept } = useInvitation(String(token));
  const room = useSceneRoom();
  return (
    <Arrival
      back
      scene={{
        room,
        picture: <GateScene room={room} />,
        folded: step.kind === "refused" || step.kind === "failed",
      }}
      footer={
        step.kind === "invited" ? (
          <>
            <Problem problem={problem} />
            <Button tall={64} label={t("operator.confirm")} busy={busy} onPress={accept} />
            <Button kind="text" label={t("operator.notNow")} onPress={() => router.replace("/")} />
          </>
        ) : undefined
      }
    >
      {step.kind === "loading" ? <EventCardBones /> : null}
      {step.kind === "invited" ? <Offer {...step} /> : null}
      {step.kind === "refused" ? <Refusal {...step} /> : null}
      {step.kind === "failed" ? <Failed onRetry={read} /> : null}
    </Arrival>
  );
}

/** Staff work is done on a phone: in the browser an operator link leads back to Home (T-803). */
export default function OperatorInviteRoute() {
  return capabilities.operatorTools ? <StaffInviteScreen /> : <Redirect href="/home" />;
}

const s = StyleSheet.create({
  head: { alignItems: "center", gap: 12 },
  tag: { flexDirection: "row" },
  title: { fontSize: 26, lineHeight: 36, letterSpacing: -0.35, textAlign: "center" },
  notice: { flexDirection: "row", gap: 12 },
  words: { flex: 1, fontSize: 15, lineHeight: 24 },
});
