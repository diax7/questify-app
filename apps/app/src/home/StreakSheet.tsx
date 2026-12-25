import type { DailyStreak } from "@questify/shared";
import { StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Meter } from "#src/components/Meter.tsx";
import { Sheet } from "#src/components/Sheet.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { dailyStreakText } from "#src/streaks/daily-streak.ts";

/** The player's own streak: how long it is, whether today counts already, and how far the next reward is. */
export function StreakSheet({
  streak,
  visible,
  onClose,
}: Readonly<{ streak: DailyStreak; visible: boolean; onClose: () => void }>) {
  const { t, language } = useI18n();
  const { headline, detail, next } = dailyStreakText(streak, t, language);
  return (
    <Sheet visible={visible} title={t("profile.streak")} onClose={onClose}>
      <View style={s.streak}>
        <Art name="flame" size={104} style={streak.today ? undefined : s.resting} />
        <AppText variant="title" style={s.centre}>
          {headline ?? detail}
        </AppText>
        {headline === null ? null : (
          <AppText muted style={s.centre}>
            {detail}
          </AppText>
        )}
      </View>
      {streak.next === null || next === null ? null : (
        <View style={s.next}>
          <View aria-hidden>
            <Meter value={streak.days} goal={streak.next.days} label="" />
          </View>
          <AppText muted style={s.centre}>
            {next}
          </AppText>
        </View>
      )}
    </Sheet>
  );
}

const s = StyleSheet.create({
  streak: { alignItems: "center", gap: 4 },
  resting: { opacity: 0.42 },
  centre: { textAlign: "center" },
  next: { gap: 6, paddingTop: 6 },
});
