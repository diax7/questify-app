import { EXPEDITION as c, formatNumber, type LevelRewards } from "@questify/shared";
import { Animated, StyleSheet, View } from "react-native";
import type { Me } from "#src/auth/player.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { BackPill } from "#src/components/BackPill.tsx";
import { Meter } from "#src/components/Meter.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { nativeDriver } from "#src/motion/timing.ts";
import { usePresence } from "#src/motion/use-presence.ts";
import { levelOfRewards, type nextReward } from "#src/questify/journey.ts";
import { levelProgress } from "#src/questify/level.ts";
import { LevelBadge } from "#src/questify/LevelBadge.tsx";
import { NextGift } from "#src/questify/NextGift.tsx";

const CREST = 48;

/** The level on its crest, and how far the next one is. */
function Level({ rewards }: Readonly<{ rewards: LevelRewards }>) {
  const { t, language } = useI18n();
  const { number: level, xp, nextLevelAt } = rewards.level;
  const left =
    nextLevelAt === null
      ? t("level.top")
      : t("me.toGo", { xp: formatNumber(Math.max(0, nextLevelAt - xp), language) });
  return (
    <>
      <LevelBadge level={level} size={CREST} />
      <View style={s.words}>
        <AppText variant="label" style={s.level}>
          {t("level.number", { level })}
        </AppText>
        <View aria-hidden>
          <Meter value={levelProgress(levelOfRewards(rewards))} goal={1} label="" />
        </View>
        <AppText muted style={s.left}>
          {left}
        </AppText>
      </View>
    </>
  );
}

/**
 * Over the road and always in sight: how far the player is, and what waits at the next level (FR-416). While their own
 * place on the road is not on the screen, the way back to it stands here instead of the first, so it never covers a post.
 */
export function LevelBar({
  rewards,
  next,
  me,
  away,
  onPlace,
  onNext,
}: Readonly<{
  rewards: LevelRewards;
  next: ReturnType<typeof nextReward>;
  me: Me;
  /** Where the player's own place is while it cannot be seen. */
  away: "up" | "down" | null;
  onPlace: () => void;
  onNext: (level: number) => void;
}>) {
  const { t } = useI18n();
  const { number: level } = rewards.level;
  const { value } = usePresence(away === null, { native: nativeDriver });
  const way =
    away === null
      ? null
      : {
          art: <LevelBadge level={level} size={32} />,
          word: t("level.number", { level }),
          away,
        };
  return (
    <View style={s.bar}>
      <View style={s.mine}>
        <Animated.View aria-hidden={away !== null} style={[s.summary, { opacity: value }]}>
          <Level rewards={rewards} />
        </Animated.View>
        <BackPill docked way={way} onPress={onPlace} />
      </View>
      {next === null ? null : (
        <NextGift item={next.item} level={next.level} me={me} onPress={() => onNext(next.level)} />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", gap: 14 },
  mine: { flex: 1 },
  summary: { flexDirection: "row", alignItems: "center", gap: 11 },
  words: { flex: 1, gap: 3 },
  level: { color: c.gold, fontSize: 16, lineHeight: 23 },
  left: { fontSize: 13, lineHeight: 19 },
});
