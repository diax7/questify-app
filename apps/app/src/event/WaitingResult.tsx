import { StyleSheet, View } from "react-native";
import { IDEA_ART } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Button } from "#src/components/Controls.tsx";
import { Note } from "#src/components/Note.tsx";
import type { FinishedRound } from "#src/event/finished-rounds.ts";
import { toldOf } from "#src/event/outcome-text.ts";
import { spanUntil } from "#src/event/span-until.ts";
import { useClock } from "#src/event/use-clock.ts";
import { finishedRounds } from "#src/event/my-rounds.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { SealFace } from "#src/seal/SealFace.tsx";

const nothing = () => undefined;

/**
 * A round that was played to its end and is not counted yet (Q-180): nothing is lost, why it waits, how long the app
 * keeps sending it by itself, and a way to send it now.
 */
export function WaitingResult({ round }: Readonly<{ round: FinishedRound }>) {
  const { t, language } = useI18n();
  const now = useClock();
  const { result, sending, held } = round;
  if (held === null) return <Sending />;
  const why = toldOf(held, t, language);
  const span = spanUntil(result.deadlineAt, now, language);
  return (
    <View style={s.waits}>
      <Note art={IDEA_ART.time} text={t("moment.resultWaits", { span })} alert />
      {why === null ? null : (
        <AppText muted style={s.why}>
          {why.text}
        </AppText>
      )}
      <Button
        label={t("play.game.resend")}
        busy={sending}
        onPress={() => finishedRounds.again(result.questId)}
      />
    </View>
  );
}

/** The first try, over in a moment as a rule: the seal's outline waits for its seal. */
export function Sending() {
  const { t } = useI18n();
  return (
    <View accessible accessibilityLiveRegion="polite" style={s.sending}>
      <SealFace type="game" size={128} mode="checking" checked landed={false} onLand={nothing} />
      <AppText style={s.why}>{t("play.game.sending")}</AppText>
    </View>
  );
}

const s = StyleSheet.create({
  waits: { gap: 14 },
  sending: { alignItems: "center", gap: 14, paddingVertical: 20 },
  why: { textAlign: "center" },
});
