import { EXPEDITION as c, formatNumber, joinList } from "@questify/shared";
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { IDEA_ART } from "#src/art/meaning.ts";
import { usePlayer, type Me } from "#src/auth/player.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Card } from "#src/components/Card.tsx";
import { Meter } from "#src/components/Meter.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { levelProgress, type QuestifyLevel } from "#src/questify/level.ts";
import { LevelBadge } from "#src/questify/LevelBadge.tsx";
import { GiftAhead } from "#src/questify/NextGift.tsx";

/** How far the next level is, and what waits there on the player's own character. */
function Level({ me, level }: Readonly<{ me: Me; level: QuestifyLevel }>) {
  const { t, language } = useI18n();
  const { nextLevelAt, nextReward } = level;
  const number = (value: number) => formatNumber(value, language);
  const way =
    nextLevelAt === null
      ? t("level.top")
      : t("journey.xpLine", { xp: number(level.xp), next: number(nextLevelAt) });
  const title = level.title[language];
  const spoken = joinList([t("level.number", { level: level.level }), title], language);
  return (
    <Card style={s.level} onPress={() => router.navigate("/journey")}>
      <LevelBadge level={level.level} size={58} />
      <View style={s.words}>
        <AppText variant="title" accessibilityLabel={spoken} numberOfLines={1} style={s.title}>
          {title}
        </AppText>
        <View aria-hidden>
          <Meter value={levelProgress(level)} goal={1} label="" />
        </View>
        <AppText muted style={s.way}>
          {way}
        </AppText>
      </View>
      {nextReward ? (
        <View
          accessible
          accessibilityRole="image"
          accessibilityLabel={t("locker.next", { item: nextReward.name[language] })}
        >
          <GiftAhead item={nextReward} level={level.level + 1} me={me} />
        </View>
      ) : null}
    </Card>
  );
}

/** Questify's own part of Home: the player's level with the reward that comes next, and the way to Questify's quests. */
export function NextReward() {
  const { t } = useI18n();
  const { state } = usePlayer();
  const me = state.status === "signed_in" ? state.me : undefined;
  return (
    <View style={s.both}>
      {me?.questify === undefined ? null : <Level me={me} level={me.questify} />}
      <Rows>
        <Row
          art={IDEA_ART.season}
          title={t("questifyQuests.title")}
          onPress={() => router.push("/questify-quests")}
        />
      </Rows>
    </View>
  );
}

const s = StyleSheet.create({
  both: { gap: 10 },
  level: { flexDirection: "row", alignItems: "center", gap: 14 },
  words: { flex: 1, gap: 5 },
  title: { fontSize: 17, lineHeight: 25 },
  way: { fontSize: 13, lineHeight: 19, color: c.shade },
});
