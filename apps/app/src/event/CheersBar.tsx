import {
  CHEER_EMOJI,
  CHEER_NAME_KEYS,
  CHEER_REACTIONS,
  EXPEDITION as c,
  type CheerReaction,
} from "@questify/shared";
import { useRef, useState } from "react";
import { Animated, Pressable, StyleSheet, View } from "react-native";
import { api } from "#src/api/app-session.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Card } from "#src/components/Card.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { secondsToWait, sendCheer } from "#src/event/cheers.ts";
import { clockText } from "#src/event/polls.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { useReduceMotion } from "#src/motion/settings.ts";
import { beat, ease, nativeDriver } from "#src/motion/timing.ts";
import { sounds } from "#src/platform/sound.ts";

type Trouble = "failed" | "over" | null;

/** Sends a cheer, and keeps the buttons at rest for the seconds the server names when they come too fast. */
function useCheer(eventId: string) {
  const [slow, setSlow] = useState({ until: 0, seconds: 0 });
  const [trouble, setTrouble] = useState<Trouble>(null);
  const cheer = async (reaction: CheerReaction) => {
    setTrouble(null);
    const answer = await sendCheer(api.session, eventId, reaction);
    if (answer.kind === "slow")
      setSlow({ until: Date.now() + answer.seconds * 1000, seconds: answer.seconds });
    else if (answer.kind === "over") setTrouble("over");
    else if (answer.kind === "network") setTrouble("failed");
  };
  return { wait: secondsToWait(slow.until, Date.now()), named: slow.seconds, trouble, cheer };
}

/** How far a cheer flies towards the screen before it is gone. */
const FLIGHT = -64;

/** One button; at each tap its cheer flies up out of it. */
function Cheer({
  reaction,
  rests,
  onPress,
}: Readonly<{ reaction: CheerReaction; rests: boolean; onPress: () => void }>) {
  const { t } = useI18n();
  const moves = useReduceMotion() === false;
  const [flown] = useState(() => new Animated.Value(1));
  const flight = useRef<Animated.CompositeAnimation>(undefined);
  const press = () => {
    sounds.cue("tap");
    onPress();
    if (!moves) return;
    flight.current?.stop();
    flown.setValue(0);
    flight.current = Animated.timing(flown, {
      toValue: 1,
      duration: beat.fly,
      easing: ease.out,
      useNativeDriver: nativeDriver,
      isInteraction: false,
    });
    flight.current.start();
  };
  const flying = {
    opacity: flown.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.9, 0] }),
    transform: [
      { translateY: flown.interpolate({ inputRange: [0, 1], outputRange: [0, FLIGHT] }) },
      { scale: flown.interpolate({ inputRange: [0, 1], outputRange: [1, 1.5] }) },
    ],
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(CHEER_NAME_KEYS[reaction])}
      accessibilityState={{ disabled: rests }}
      disabled={rests}
      onPress={press}
      style={({ pressed }) => [s.cheer, pressed && s.pressed, rests && s.resting]}
    >
      <AppText style={s.emoji}>{CHEER_EMOJI[reaction]}</AppText>
      <Animated.View
        aria-hidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
        style={[s.flying, flying]}
      >
        <AppText style={s.emoji}>{CHEER_EMOJI[reaction]}</AppText>
      </Animated.View>
    </Pressable>
  );
}

/**
 * Cheers for the big screen (T-509, FR-1841), only while the owner's moment runs: five fixed reactions, no text. A moment
 * that ended or a lost connection says so in one line and never blocks anything else. `now` is the server's time.
 */
export function CheersBar({
  eventId,
  endsAt,
  now,
}: Readonly<{ eventId: string; endsAt: string; now: number }>) {
  const { t } = useI18n();
  const { wait, named, trouble, cheer } = useCheer(eventId);
  const rests = wait > 0;
  const words = rests
    ? t("cheers.slow", { seconds: String(wait) })
    : trouble === null
      ? null
      : t(trouble === "over" ? "cheers.over" : "cheers.failed");
  return (
    <Card tone="glow">
      <View style={s.head}>
        <AppText variant="label" style={s.title}>
          {t("cheers.prompt")}
        </AppText>
        <Tag
          tone="hot"
          icon="hourglass-outline"
          label={clockText(Math.max(0, Date.parse(endsAt) - now) / 1000)}
        />
      </View>
      <View style={s.cheers}>
        {CHEER_REACTIONS.map((reaction) => (
          <Cheer
            key={reaction}
            reaction={reaction}
            rests={rests}
            onPress={() => void cheer(reaction)}
          />
        ))}
      </View>
      {words === null ? null : (
        <AppText
          muted
          accessibilityRole="alert"
          // The seconds count down on the screen; read out, they are said once.
          accessibilityLabel={rests ? t("cheers.slow", { seconds: String(named) }) : undefined}
          style={s.words}
        >
          {words}
        </AppText>
      )}
    </Card>
  );
}

const SIZE = 48;

const s = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  title: { flex: 1, fontSize: 16, lineHeight: 24 },
  // Five of them stand beside each other on the narrowest phone.
  cheers: { flexDirection: "row", justifyContent: "space-between", paddingTop: 4 },
  cheer: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: c.rule,
    backgroundColor: c.paper,
  },
  pressed: { transform: [{ scale: 0.9 }] },
  resting: { opacity: 0.4 },
  flying: { position: "absolute" },
  emoji: { fontSize: 25, lineHeight: 34 },
  words: { fontSize: 14, lineHeight: 21 },
});
