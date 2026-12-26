import { formatNumber } from "@questify/shared";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { IDEA_ART } from "#src/art/meaning.ts";
import { Tag } from "#src/components/Tag.tsx";
import { secondsLeftOf } from "#src/games/round.ts";
import { useI18n } from "#src/i18n/provider.tsx";

/** The seconds left on the round's clock, read four times a second; `onTimeUp` runs once when they reach 0. */
export function useTimeLeft(
  limitSeconds: number,
  elapsed: () => number,
  onTimeUp: () => void,
): number {
  const [left, setLeft] = useState(limitSeconds);
  const timeUp = useRef(onTimeUp);
  timeUp.current = onTimeUp;
  useEffect(() => {
    const ticking = setInterval(() => {
      const now = secondsLeftOf(limitSeconds, elapsed());
      setLeft(now);
      if (now === 0) {
        clearInterval(ticking);
        timeUp.current();
      }
    }, 250);
    return () => clearInterval(ticking);
  }, [limitSeconds, elapsed]);
  return left;
}

const LINE = 30;
const GAP = 14;

/** What the line above a board takes of its room. */
export const STATUS_ROOM = LINE + GAP;

/** From here on the clock is warm. */
const LAST_SECONDS = 10;

/** Above every board: the time left, and what has been reached so far (moves, catches or points), in Western digits. */
export function GameStatus({
  secondsLeft,
  reached,
}: Readonly<{ secondsLeft: number; reached: string }>) {
  const { t, language } = useI18n();
  return (
    <View style={s.status}>
      <View accessibilityRole="timer">
        <Tag
          art={IDEA_ART.time}
          tone={secondsLeft <= LAST_SECONDS ? "hot" : "calm"}
          label={t("play.game.timeLeft", { seconds: formatNumber(secondsLeft, language) })}
        />
      </View>
      {/* A tag alone starts its line at the top: in a part of its own it stands in the middle, like the clock. */}
      <View>
        <Tag label={reached} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  status: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    height: LINE,
    marginBottom: GAP,
  },
});
