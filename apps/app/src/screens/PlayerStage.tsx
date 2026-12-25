import { EXPEDITION as c, formatNumber, type LocalizedText } from "@questify/shared";
import { router, useIsFocused } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import type { Me } from "#src/auth/player.tsx";
import { isolatedLtr } from "#src/auth/sign-in-api.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Meter } from "#src/components/Meter.tsx";
import { RoundButton } from "#src/components/RoundButton.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { levelProgress, type QuestifyLevel } from "#src/questify/level.ts";
import { NextGift } from "#src/questify/NextGift.tsx";
import { CharacterStage, type Look } from "#src/screens/CharacterStage.tsx";
import { stageRoom } from "#src/screens/stage-room.ts";
import { useStageWidth } from "#src/screens/StagePage.tsx";

/** The whole hall with a character on its stage, and on the floor before it what the page says about its player. */
export function Hall({
  look,
  level,
  lively = true,
  onPress,
  over,
  children,
}: Readonly<{
  /** Null while it is not known who stands there, or when nobody does. */
  look: Look | null;
  level?: number | undefined;
  lively?: boolean;
  /** A tap on the character. The page has a button of its own for the same, so a screen reader is told once. */
  onPress?: (() => void) | undefined;
  /** Who stands there instead of a character. */
  over?: ((size: number) => ReactNode) | undefined;
  children?: ReactNode;
}>) {
  const room = stageRoom("hall", useStageWidth());
  const guest = room.ring.width * 0.86;
  // Behind another page or tab nothing moves.
  const looked = useIsFocused();
  return (
    <View style={{ minHeight: room.height }}>
      <View style={s.behind}>
        <CharacterStage room={room} look={look} level={level} lively={lively && looked} />
      </View>
      <Pressable
        accessible={false}
        importantForAccessibility="no"
        tabIndex={-1}
        disabled={onPress === undefined}
        onPress={onPress}
        style={[s.front, { height: room.floor }]}
      >
        {over === undefined ? null : (
          <View style={{ position: "absolute", bottom: room.floor - room.feet - guest * 0.02 }}>
            {over(guest)}
          </View>
        )}
      </Pressable>
      <View style={s.words}>{children}</View>
    </View>
  );
}

/** Usernames have up to 20 letters: a long one is written smaller, so it stays on its line. */
const sizeOf = (username: string) => (username.length > 13 ? s.long : null);

/** A player's name with the way to change it, their level, and how far the next one is. */
export function OwnName({ me }: Readonly<{ me: Me }>) {
  const { t } = useI18n();
  const { username, questify: level } = me;
  return (
    <>
      <View style={s.named}>
        {/* As wide as the button on the other side, so the name stands in the middle. */}
        <View style={s.balance} />
        <AppText
          variant="display"
          accessibilityRole="header"
          numberOfLines={2}
          maxFontSizeMultiplier={1.5}
          style={[s.name, sizeOf(username)]}
        >
          {isolatedLtr(`@${username}`)}
        </AppText>
        <RoundButton
          icon="pencil"
          label={t("profile.edit")}
          quiet
          onPress={() => router.push("/edit-profile")}
        />
      </View>
      {level === undefined ? null : (
        <>
          <LevelLine level={level.level} title={level.title} />
          <NextLevel me={me} level={level} />
        </>
      )}
    </>
  );
}

/** "Level 8 · Traveller": the number of the crest in words, and the name of that part of the road. */
export function LevelLine({ level, title }: Readonly<{ level: number; title: LocalizedText }>) {
  const { t, language } = useI18n();
  return (
    <AppText variant="label" style={s.level}>
      {t("level.number", { level })} · {title[language]}
    </AppText>
  );
}

/** How far the next level is, and what waits there: a tap leads to the road (FR-416). */
function NextLevel({ me, level }: Readonly<{ me: Me; level: QuestifyLevel }>) {
  const { t, language } = useI18n();
  const { nextLevelAt, nextReward: item } = level;
  const words =
    nextLevelAt === null
      ? t("level.top")
      : t("me.toGo", { xp: formatNumber(Math.max(0, nextLevelAt - level.xp), language) });
  return (
    <View style={s.next}>
      <View style={s.way}>
        <Meter value={levelProgress(level)} goal={1} label={t("level.progress")} />
        <AppText muted style={s.toGo}>
          {words}
        </AppText>
      </View>
      {item == null ? null : (
        <NextGift
          item={item}
          level={level.level + 1}
          me={me}
          onPress={() => router.navigate("/journey")}
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  behind: { position: "absolute", top: 0, start: 0 },
  front: { alignItems: "center" },
  words: { alignItems: "center", gap: 2, paddingHorizontal: 18, paddingBottom: 10 },
  named: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 2 },
  balance: { width: 44 },
  name: { flexShrink: 1, textAlign: "center", fontSize: 26, lineHeight: 36 },
  long: { fontSize: 20, lineHeight: 29 },
  level: { color: c.gold, fontSize: 14, lineHeight: 21, textAlign: "center" },
  next: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    width: "100%",
    maxWidth: 340,
    minHeight: 48,
    paddingTop: 4,
  },
  way: { flex: 1, gap: 5 },
  toGo: { fontSize: 13, lineHeight: 19, textAlign: "center" },
});
