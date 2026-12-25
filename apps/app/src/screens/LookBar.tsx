import { EXPEDITION as c, formatNumber } from "@questify/shared";
import { router } from "expo-router";
import { useEffect, useRef, type ReactNode } from "react";
import { Animated, StyleSheet, View } from "react-native";
import type { Me } from "#src/auth/player.tsx";
import { Button, Problem } from "#src/components/Controls.tsx";
import { Meter } from "#src/components/Meter.tsx";
import { useBottomEdge } from "#src/components/PageBody.tsx";
import { Row } from "#src/components/Row.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { PAGE } from "#src/event/stage.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { Enter } from "#src/motion/Enter.tsx";
import { beat, nativeDriver } from "#src/motion/timing.ts";
import { usePresence } from "#src/motion/use-presence.ts";
import { AchievementBadge } from "#src/questify/AchievementBadge.tsx";
import { reachLine } from "#src/questify/journey.ts";
import { levelProgress } from "#src/questify/level.ts";
import { LevelBadge } from "#src/questify/LevelBadge.tsx";
import type { Thing } from "#src/screens/locker-shelf.ts";
import { COLUMN } from "#src/screens/StagePage.tsx";
import type { Fitting } from "#src/screens/use-locker.ts";
import { useAloud } from "#src/souk/aloud.ts";

/** What the rows of the page keep free for it. */
export const BAR = 92;

type Waiting = Extract<Thing, { what: "level" | "achievement" }>;

/** What holds a thing back: the post where it waits and how far that is, or its achievement. A tap leads there. */
function WayTo({ thing, me }: Readonly<{ thing: Waiting; me: Me }>) {
  const { t, language } = useI18n();
  const title = thing.item.name[language];
  if (thing.what === "achievement") {
    const { reward } = thing;
    return (
      <Row
        lead={
          <AchievementBadge
            visualKey={reward.visualKey}
            tier={null}
            letter={Array.from(reward.name[language])[0] ?? "?"}
            size={44}
          />
        }
        title={title}
        note={reachLine(t, language, reward)}
        onPress={() => router.push("/achievements")}
      />
    );
  }
  const mine = me.questify ?? { xp: 0, levelFrom: 0, nextLevelAt: null };
  const left = t("me.toGo", { xp: formatNumber(Math.max(0, thing.xpFrom - mine.xp), language) });
  return (
    <Row
      lead={<LevelBadge level={thing.level} size={44} />}
      title={title}
      note={left}
      facts={
        <View aria-hidden>
          <Meter value={levelProgress(mine, thing.xpFrom)} goal={1} label="" height={7} />
        </View>
      }
      onPress={() => router.navigate("/journey")}
    />
  );
}

/** Keep the change, or take it back: not before it is known what there is to go back to. */
function Choice({ busy, unsure, problem, undo, save }: Fitting) {
  const { t } = useI18n();
  return (
    <>
      <Problem problem={problem} />
      <View style={s.choice}>
        <View style={s.undo}>
          <Button kind="quiet" label={t("me.undo")} disabled={busy || unsure} onPress={undo} />
        </View>
        <View style={s.save}>
          <Button label={t("locker.equip")} busy={busy} onPress={save} />
        </View>
      </View>
    </>
  );
}

function Saved({ told }: Pick<Fitting, "told">) {
  const { t } = useI18n();
  useAloud(t("locker.saved"));
  useEffect(() => {
    const timer = setTimeout(told, beat.story);
    return () => clearTimeout(timer);
  }, [told]);
  return (
    <View accessibilityRole="alert" style={s.saved}>
      <Tag tone="good" icon="checkmark" label={t("locker.saved")} />
    </View>
  );
}

/** What there is to say about the look on the stage; null while it is the one that is worn. */
function said(fitting: Fitting, me: Me): ReactNode {
  const { held, changed, saved, told } = fitting;
  if (held !== null && (held.what === "level" || held.what === "achievement"))
    return <WayTo key={held.key} thing={held} me={me} />;
  if (changed) return <Choice key="choice" {...fitting} />;
  return saved ? <Saved key="saved" told={told} /> : null;
}

/** Comes up over the end of the shelf when something was tried on, and goes when the look is the player's own again. */
export function LookBar({ fitting, me }: Readonly<{ fitting: Fitting; me: Me }>) {
  const edge = useBottomEdge();
  const now = said(fitting, me);
  const last = useRef<ReactNode>(null);
  if (now !== null) last.current = now;
  const { drawn, value } = usePresence(now !== null, { native: nativeDriver });
  if (!drawn) return null;
  const translateY = value.interpolate({ inputRange: [0, 1], outputRange: [BAR + edge, 0] });
  return (
    <Animated.View
      pointerEvents={now === null ? "none" : "auto"}
      style={[s.bar, { paddingBottom: 12 + edge, transform: [{ translateY }] }]}
    >
      <Enter key={keyOf(last.current)} rise={6} style={s.column}>
        {last.current}
      </Enter>
    </Animated.View>
  );
}

const keyOf = (shown: ReactNode): string =>
  typeof shown === "object" && shown !== null && "key" in shown ? String(shown.key) : "";

const s = StyleSheet.create({
  bar: {
    position: "absolute",
    start: 0,
    end: 0,
    bottom: 0,
    paddingTop: 11,
    borderTopWidth: 1,
    borderTopColor: c.rule,
    backgroundColor: c.paper,
    boxShadow: "0 -6px 18px #3A24101F",
  },
  column: {
    width: "100%",
    maxWidth: COLUMN,
    minHeight: 60,
    alignSelf: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: PAGE,
  },
  choice: { flexDirection: "row", gap: 10 },
  undo: { flex: 2 },
  save: { flex: 3 },
  saved: { flexDirection: "row", justifyContent: "center" },
});
