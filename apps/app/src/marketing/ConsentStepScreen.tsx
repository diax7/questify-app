import { MARKETING_CHANNELS, type MessageKey } from "@questify/shared";
import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { api } from "#src/api/app-session.ts";
import { Art } from "#src/art/Art.tsx";
import { IDEA_ART } from "#src/art/meaning.ts";
import { usePlayer } from "#src/auth/player.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Arrival } from "#src/components/Arrival.tsx";
import { useSceneRoom } from "#src/components/arrival-room.ts";
import { Alarm, Button } from "#src/components/Controls.tsx";
import { SwitchRow } from "#src/components/SwitchRow.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { saveMarketing } from "#src/marketing/marketing-api.ts";
import {
  CHANNEL_TEXT,
  NO_TICKS,
  askNoMoreThisRun,
  consentNotice,
  signupBody,
  type Ticks,
} from "#src/marketing/marketing-flow.ts";

/** Sends one answer for all three channels. `busy` is the answer on its way: the choices, or none of them. */
function useAnswer() {
  const { state, reload } = usePlayer();
  const playerId = state.status === "signed_in" ? state.me?.id : undefined;
  const [busy, setBusy] = useState<"save" | "skip">();
  const [notice, setNotice] = useState<MessageKey | null>(null);

  const answer = async (by: "save" | "skip", chosen: Ticks) => {
    setBusy(by);
    setNotice(null);
    const outcome = await saveMarketing(api.session, signupBody(chosen));
    if (outcome.kind === "saved" || outcome.kind === "signed_out") {
      if (outcome.kind === "saved" && playerId !== undefined) askNoMoreThisRun(playerId);
      await reload();
      router.replace(outcome.kind === "saved" ? "/" : "/home");
      return;
    }
    // An account that may not opt in is told so; reading the profile again ends the step for it.
    if (outcome.kind === "age") await reload();
    setNotice(consentNotice(outcome));
    setBusy(undefined);
  };
  return { busy, notice, answer };
}

/** The horn of the news, over the question; beside it in a wide window. */
function useScene() {
  const room = useSceneRoom("line");
  const size = room.wide ? 220 : Math.min(116, room.height - room.clear);
  const height = room.wide ? room.height : room.clear + size;
  return {
    room: { ...room, height },
    bare: true,
    picture: (
      <View style={[s.picture, { width: room.width, height }, room.wide && s.beside]}>
        <Art name={IDEA_ART.announcement} size={size} />
      </View>
    ),
  };
}

/**
 * The one-time marketing step after sign-up (FR-735, ADR-316): three separate switches, all off, with Save and "No
 * offers, thanks", both always in view. Either answer is recorded for all three channels, so the step is never asked
 * again; the settings screen changes any of them later. The wording is not part of the privacy policy and nothing here
 * is required.
 */
export function ConsentStepScreen() {
  const { t } = useI18n();
  const [ticks, setTicks] = useState<Ticks>(NO_TICKS);
  const { busy, notice, answer } = useAnswer();
  const waits = busy !== undefined;
  return (
    <Arrival
      title={t("marketing.title")}
      scene={useScene()}
      footer={
        <>
          {notice === null ? null : <Alarm text={t(notice)} />}
          <Button
            label={t("marketing.save")}
            busy={busy === "save"}
            disabled={waits}
            onPress={() => void answer("save", ticks)}
          />
          <Button
            kind="quiet"
            label={t("marketing.skip")}
            busy={busy === "skip"}
            disabled={waits}
            onPress={() => void answer("skip", NO_TICKS)}
          />
        </>
      }
    >
      <AppText>{t("marketing.intro")}</AppText>
      <View style={s.channels}>
        {MARKETING_CHANNELS.map((channel) => (
          <SwitchRow
            key={channel}
            title={CHANNEL_TEXT[channel].title}
            about={CHANNEL_TEXT[channel].about}
            on={ticks[channel]}
            disabled={waits}
            onChange={(on) => setTicks((current) => ({ ...current, [channel]: on }))}
          />
        ))}
      </View>
      <AppText muted>{t("marketing.stop")}</AppText>
    </Arrival>
  );
}

const s = StyleSheet.create({
  picture: { alignItems: "center", justifyContent: "flex-end" },
  beside: { justifyContent: "center" },
  channels: { gap: 10 },
});
