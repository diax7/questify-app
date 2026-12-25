import { EXPEDITION as c, formatNumber } from "@questify/shared";
import { router } from "expo-router";
import { useEffect, useRef, type RefObject } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { IDEA_ART } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Card } from "#src/components/Card.tsx";
import { Button } from "#src/components/Controls.tsx";
import { Meter } from "#src/components/Meter.tsx";
import { OnTone } from "#src/components/Tone.tsx";
import { nextText, type GameKind, type WayOn } from "#src/daily/daily-lines.ts";
import type { Ending } from "#src/daily/use-daily.ts";
import { useClock } from "#src/event/use-clock.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { Enter } from "#src/motion/Enter.tsx";
import { useFlight } from "#src/motion/Flight.tsx";
import { Nudge } from "#src/motion/Nudge.tsx";
import { beat } from "#src/motion/timing.ts";
import { useAfter } from "#src/motion/use-after.ts";
import { sounds } from "#src/platform/sound.ts";
import { levelProgress, type QuestifyLevel } from "#src/questify/level.ts";
import { LevelBadge } from "#src/questify/LevelBadge.tsx";
import { useAloud } from "#src/souk/aloud.ts";
import { spokenLabel } from "#src/streaks/lines.ts";

/** On a window lower than this the card is as high as the keys whose place it takes. */
const LOW = 680;
/** On one narrower than this the day of the next game and the way on share their line in smaller letters. */
const SLIM = 350;

/** The player's crest with how far its next level is. */
function LevelLine({
  level,
  crest,
  landed,
  size,
}: Readonly<{
  level: QuestifyLevel;
  crest: RefObject<View | null>;
  landed: boolean;
  size: number;
}>) {
  const { t, language } = useI18n();
  const number = (value: number) => formatNumber(value, language);
  const way =
    level.nextLevelAt === null
      ? t("level.top")
      : t("journey.xpLine", { xp: number(level.xp), next: number(level.nextLevelAt) });
  return (
    <View style={s.line}>
      <View ref={crest} collapsable={false}>
        <Nudge cue={landed}>
          <LevelBadge level={level.level} size={size} />
        </Nudge>
      </View>
      <View style={s.way}>
        <View aria-hidden>
          <Meter value={levelProgress(level)} goal={1} label="" settled />
        </View>
        <AppText
          muted
          accessibilityLabel={spokenLabel([t("level.number", { level: level.level }), way])}
          maxFontSizeMultiplier={1.3}
          style={s.small}
        >
          {way}
        </AppText>
      </View>
    </View>
  );
}

/** When the next game opens, a day and an hour and never a timer (ADR-300), and beside it what can be done now. */
function Next({
  kind,
  endsOn,
  on: { label, to },
  slim,
}: Readonly<{ kind: GameKind; endsOn: string; on: WayOn; slim: boolean }>) {
  const { t, language } = useI18n();
  const now = new Date(useClock());
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return (
    <View style={s.next}>
      <View accessible style={s.opens}>
        <AppText muted maxFontSizeMultiplier={1.3} style={s.small}>
          {t(kind === "word" ? "me.nextWord" : "me.nextChallenge")}
        </AppText>
        <AppText variant="label" maxFontSizeMultiplier={1.3} style={[s.when, slim && s.slimmer]}>
          {nextText({ endsOn }, now, zone, language, t)}
        </AppText>
      </View>
      <View style={s.on}>
        <Button label={label} onPress={() => router.replace(to)} />
      </View>
    </View>
  );
}

/**
 * The end of a daily game: what it came to, its XP on the way to the player's crest, when the next one opens and the one
 * way on. The XP flies only for a game that ended before the player's eyes.
 */
export function DailyResult({
  kind,
  title,
  xp,
  endsOn,
  on,
  ending: { fresh, level, landed, land },
}: Readonly<{
  kind: GameKind;
  title: string;
  xp: number;
  endsOn: string;
  on: WayOn;
  ending: Ending;
}>) {
  const { t } = useI18n();
  const { width, height } = useWindowDimensions();
  const low = height < LOW;
  const slim = width < SLIM;
  const { field, from, to, layer, launch } = useFlight(IDEA_ART.xp);
  const due = useAfter(fresh, beat.reveal + beat.arrive);
  const gone = useRef(false);
  useEffect(() => {
    if (!due || gone.current) return;
    gone.current = true;
    launch(xp, () => {
      if (xp > 0) sounds.cue("coins");
      land();
    });
  }, [due, launch, land, xp]);
  useAloud(fresh ? title : null);
  return (
    <Enter rise={24} style={s.all}>
      <OnTone tone="paper">
        <View ref={field} collapsable={false}>
          <Card style={[s.card, low && s.low, slim && s.slim]}>
            <View accessibilityLiveRegion="polite" style={s.head}>
              <AppText variant="title" accessibilityRole="header" style={s.title}>
                {title}
              </AppText>
              {xp > 0 ? (
                <View ref={from} collapsable={false} style={s.xp}>
                  <Art name={IDEA_ART.xp} size={28} />
                  <AppText variant="title" maxFontSizeMultiplier={1.3} style={s.amount}>
                    {t("daily.xp", { xp })}
                  </AppText>
                </View>
              ) : null}
            </View>
            {level === undefined ? null : (
              <LevelLine level={level} crest={to} landed={fresh && landed} size={low ? 34 : 38} />
            )}
            <Next {...{ kind, endsOn, on, slim }} />
          </Card>
          {layer}
        </View>
      </OnTone>
    </Enter>
  );
}

const s = StyleSheet.create({
  all: { alignSelf: "center", width: "100%", maxWidth: 460 },
  card: {
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 22,
    boxShadow: "0 12px 28px #00000059",
  },
  low: { gap: 6, paddingVertical: 9 },
  slim: { paddingHorizontal: 12 },
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  title: { flex: 1, fontSize: 20, lineHeight: 28 },
  small: { fontSize: 14, lineHeight: 21 },
  xp: { flexDirection: "row", alignItems: "center", gap: 5 },
  amount: { fontSize: 19, lineHeight: 28, color: c.brassInk },
  line: { flexDirection: "row", alignItems: "center", gap: 10 },
  way: { flex: 1, gap: 3 },
  next: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingTop: 7,
    borderTopWidth: 1,
    borderTopColor: c.rule,
  },
  opens: { flexGrow: 1, flexShrink: 1 },
  when: { fontSize: 15, lineHeight: 23 },
  slimmer: { fontSize: 13, lineHeight: 20 },
  on: { flexShrink: 1, maxWidth: "62%" },
});
