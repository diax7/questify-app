import {
  EXPEDITION as c,
  formatNumber,
  type Achievement,
  type AchievementReward,
  type AchievementTier,
} from "@questify/shared";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { api } from "#src/api/app-session.ts";
import { Art } from "#src/art/Art.tsx";
import { MEDAL_ART } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Card } from "#src/components/Card.tsx";
import { Loaded } from "#src/components/Loaded.tsx";
import { Meter } from "#src/components/Meter.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { Enter } from "#src/motion/Enter.tsx";
import { Bone, Loading } from "#src/motion/Skeleton.tsx";
import { AchievementBadge } from "#src/questify/AchievementBadge.tsx";
import { AchievementSheet } from "#src/questify/AchievementSheet.tsx";
import { goalOf } from "#src/questify/achievement-steps.ts";
import { fetchAchievements, fetchLevelRewards } from "#src/questify/questify-api.ts";
import { useNewMedals } from "#src/questify/use-new-medals.ts";
import { useRead } from "#src/questify/use-read.ts";

const BADGE = 92;

type Medal = ReturnType<ReturnType<typeof useNewMedals>>;

/** The badge of an achievement; which medal it has is said in words too. */
function Badge({
  achievement,
  medal: { tier, news },
  size,
}: Readonly<{ achievement: Achievement; medal: Medal; size: number }>) {
  const { t, language } = useI18n();
  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={tier === null ? t("me.locked") : t(`achievements.tier.${tier}`)}
    >
      <AchievementBadge
        visualKey={achievement.visualKey}
        tier={tier}
        letter={Array.from(achievement.name[language])[0] ?? "?"}
        size={size}
        news={news}
      />
    </View>
  );
}

/** The medal a count works towards stands beside it, pale until it is won. */
function Aim({ tier, won }: Readonly<{ tier: AchievementTier; won: boolean }>) {
  const { t } = useI18n();
  return (
    <View accessibilityRole="image" accessibilityLabel={t(`achievements.tier.${tier}`)}>
      <Art name={MEDAL_ART[tier]} size={won ? 26 : 21} style={won ? null : s.pale} />
    </View>
  );
}

/** How far the next medal is: the bar, and under it that medal with the number. After the last one there is no way left. */
function Count({ achievement, wide }: Readonly<{ achievement: Achievement; wide: boolean }>) {
  const { t, language } = useI18n();
  const { next, progress } = achievement;
  const goal = goalOf(achievement);
  const total = formatNumber(goal, language);
  const done = Math.min(progress, goal);
  return (
    <View style={s.count}>
      {next === null ? null : (
        <View aria-hidden>
          <Meter value={done} goal={goal} label="" settled />
        </View>
      )}
      <View style={[s.aim, wide && s.under]}>
        <Aim tier={next?.tier ?? "gold"} won={next === null} />
        <AppText variant="label" style={s.number}>
          {next === null ? total : t("me.of", { done: formatNumber(done, language), total })}
        </AppText>
      </View>
    </View>
  );
}

/** One achievement. The last of an odd number lies across the page, so no hole stands beside it. */
function Tile({
  achievement,
  medal,
  wide,
  onPress,
}: Readonly<{ achievement: Achievement; medal: Medal; wide: boolean; onPress: () => void }>) {
  const { language } = useI18n();
  return (
    <Card onPress={onPress} style={[s.tile, wide && s.wide]}>
      <Badge achievement={achievement} medal={medal} size={BADGE} />
      <View style={[s.words, wide && s.beside]}>
        <AppText variant="label" numberOfLines={2} style={[s.name, wide && s.start]}>
          {achievement.name[language]}
        </AppText>
        <Count achievement={achievement} wide={wide} />
      </View>
    </Card>
  );
}

const Coming = () => (
  <Loading>
    <View style={s.grid}>
      {[0, 1, 2, 3].map((tile) => (
        <View key={tile} style={s.cell}>
          <Bone height={184} radius={20} />
        </View>
      ))}
      <View style={s.row}>
        <Bone height={124} radius={20} />
      </View>
    </View>
  </Loading>
);

/** The player's achievements with what each gives; the gifts may be missing, the achievements may not. */
export function useAchievements(reloadOn: readonly unknown[]) {
  return useRead(async () => {
    const [achievements, rewards] = await Promise.all([
      fetchAchievements(api.session),
      fetchLevelRewards(api.session),
    ]);
    return achievements === null ? null : { achievements, rewards: rewards?.achievements ?? [] };
  }, reloadOn);
}

type Read = ReturnType<typeof useAchievements>;

function Grid({
  achievements,
  rewards,
}: Readonly<{ achievements: readonly Achievement[]; rewards: readonly AchievementReward[] }>) {
  const [open, setOpen] = useState<string | null>(null);
  const [last, setLast] = useState<string | null>(null);
  const shown = achievements.find(({ id }) => id === (open ?? last)) ?? null;
  const medalOf = useNewMedals(achievements);
  const odd = achievements.length % 2 === 1;
  return (
    <>
      <View style={s.grid}>
        {achievements.map((achievement, index) => {
          const wide = odd && index === achievements.length - 1;
          return (
            <Enter key={achievement.id} index={index} style={wide ? s.row : s.cell}>
              <Tile
                achievement={achievement}
                medal={medalOf(achievement)}
                wide={wide}
                onPress={() => {
                  setLast(achievement.id);
                  setOpen(achievement.id);
                }}
              />
            </Enter>
          );
        })}
      </View>
      <AchievementSheet
        achievement={shown}
        reward={rewards.find(({ id }) => id === shown?.id)}
        visible={open !== null}
        onClose={() => setOpen(null)}
      />
    </>
  );
}

/** Your achievements (FR-707, FR-708): what is earned shines, the rest are silhouettes, and each says how far it is. */
export const OwnAchievements = ({ read }: Readonly<{ read: Read }>) => (
  <Loaded read={read} outline={<Coming />}>
    {(data) => <Grid {...data} />}
  </Loaded>
);

/**
 * Another player's achievements: the server sends tiers only, so names and art come from the viewer's own catalog
 * (the same five for everyone) and the progress it holds is the viewer's, never shown here.
 */
export function PublicAchievements({
  tiers,
}: Readonly<{ tiers: ReadonlyArray<Readonly<{ id: string; tier: AchievementTier | null }>> }>) {
  const { language } = useI18n();
  const read = useRead(() => fetchAchievements(api.session), []);
  return (
    <Loaded read={read} outline={<Bone height={148} radius={20} />} size="section">
      {(catalog) => (
        <View style={s.shelf}>
          {catalog.flatMap((entry) => {
            const theirs = tiers.find(({ id }) => id === entry.id);
            if (theirs === undefined) return [];
            return [
              <View key={entry.id} accessible style={s.theirs}>
                <Badge achievement={entry} medal={theirs} size={76} />
                <AppText variant="label" numberOfLines={2} style={s.name}>
                  {entry.name[language]}
                </AppText>
              </View>,
            ];
          })}
        </View>
      )}
    </Loaded>
  );
}

const s = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 12 },
  cell: { width: "48.3%" },
  row: { width: "100%" },
  tile: { flexGrow: 1, alignItems: "center", paddingHorizontal: 12, paddingTop: 16 },
  wide: { flexDirection: "row", gap: 16, paddingBottom: 18 },
  words: { alignSelf: "stretch", flexGrow: 1, justifyContent: "space-between", gap: 8 },
  beside: { flex: 1, alignSelf: "center", justifyContent: "center" },
  name: { fontSize: 15, lineHeight: 22, textAlign: "center", color: c.ink },
  start: { textAlign: "auto", fontSize: 17, lineHeight: 26 },
  count: { gap: 6 },
  aim: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  under: { justifyContent: "flex-start" },
  pale: { opacity: 0.5 },
  number: { fontSize: 14, lineHeight: 21 },
  shelf: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", rowGap: 16 },
  theirs: { width: "33.3%", alignItems: "center", gap: 6, paddingHorizontal: 4 },
});
