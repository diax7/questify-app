import { formatNumber, type Achievement, type AchievementReward } from "@questify/shared";
import { StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { MEDAL_ART } from "#src/art/meaning.ts";
import { usePlayer } from "#src/auth/player.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Meter } from "#src/components/Meter.tsx";
import { Sheet } from "#src/components/Sheet.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { AchievementBadge } from "#src/questify/AchievementBadge.tsx";
import { goalOf, stepsOf, type Step } from "#src/questify/achievement-steps.ts";
import { TryOn } from "#src/questify/TryOn.tsx";
import { WearButton } from "#src/questify/WearButton.tsx";

const MEDAL = 46;

/** One medal at the end of its stretch, with the count it takes under it. */
function Stretch({ step }: Readonly<{ step: Step }>) {
  const { language } = useI18n();
  return (
    <View style={s.stretch}>
      <View style={s.way}>
        <Meter value={step.filled} goal={1} label="" height={8} />
      </View>
      <View style={s.end}>
        <Art name={MEDAL_ART[step.tier]} size={MEDAL} style={step.reached ? null : s.ahead} />
        <AppText variant="label" maxFontSizeMultiplier={1.4} style={s.target}>
          {formatNumber(step.target, language)}
        </AppText>
      </View>
    </View>
  );
}

/** Bronze, silver, gold: the line through them is filled as far as the player has come. */
function Way({ achievement }: Readonly<{ achievement: Achievement }>) {
  const { t, language } = useI18n();
  const steps = stepsOf(achievement);
  const number = (value: number) => formatNumber(value, language);
  const said = steps.map(
    ({ tier, target }) => `${t(`achievements.tier.${tier}`)}: ${number(target)}`,
  );
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={said.join(". ")}>
      <View aria-hidden style={s.steps}>
        {steps.map((step) => (
          <Stretch key={step.tier} step={step} />
        ))}
      </View>
    </View>
  );
}

/** What this achievement gives, on the player's own character. */
function Gift({ reward }: Readonly<{ reward: AchievementReward }>) {
  const { state } = usePlayer();
  const me = state.status === "signed_in" ? state.me : undefined;
  if (me === undefined) return null;
  const { item, owned, tier } = reward;
  return (
    <View style={s.gift}>
      <TryOn item={item} me={me} lead={<Art name={MEDAL_ART[tier]} size={26} />} />
      {owned ? <WearButton items={[item]} /> : null}
    </View>
  );
}

/** One achievement, close: its badge, the way through its three medals, and what it gives. */
export function AchievementSheet({
  achievement,
  reward,
  visible,
  onClose,
}: Readonly<{
  achievement: Achievement | null;
  reward: AchievementReward | undefined;
  visible: boolean;
  onClose: () => void;
}>) {
  const { t, language } = useI18n();
  const name = achievement?.name[language] ?? "";
  return (
    <Sheet visible={visible} title={name} onClose={onClose}>
      {achievement === null ? null : (
        <View style={s.all}>
          <View style={s.top}>
            <AchievementBadge
              visualKey={achievement.visualKey}
              tier={achievement.tier}
              letter={Array.from(name)[0] ?? "?"}
              size={124}
            />
            <AppText variant="title" style={s.count}>
              {achievement.next === null
                ? t("achievements.topTier")
                : t("me.of", {
                    done: formatNumber(
                      Math.min(achievement.progress, goalOf(achievement)),
                      language,
                    ),
                    total: formatNumber(goalOf(achievement), language),
                  })}
            </AppText>
          </View>
          <Way achievement={achievement} />
          {reward === undefined ? null : <Gift key={reward.item.id} reward={reward} />}
        </View>
      )}
    </Sheet>
  );
}

const s = StyleSheet.create({
  all: { gap: 18, paddingBottom: 10 },
  top: { alignItems: "center", gap: 8 },
  count: { textAlign: "center" },
  steps: { flexDirection: "row", alignItems: "flex-start" },
  stretch: { flex: 1, flexDirection: "row" },
  way: { flex: 1, paddingTop: MEDAL / 2 - 4, paddingHorizontal: 4 },
  end: { alignItems: "center", gap: 2, minWidth: MEDAL },
  ahead: { opacity: 0.38 },
  target: { fontSize: 15, lineHeight: 22 },
  gift: { gap: 10 },
});
