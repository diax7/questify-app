import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c } from "@questify/shared";
import { useEffect, useState } from "react";
import { Animated, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { SpinningCoin } from "#src/components/motion.tsx";
import type { LineIcon } from "#src/components/Row.tsx";
import { OnTone, type Tone } from "#src/components/Tone.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { useReduceMotion } from "#src/motion/settings.ts";
import { beat, ease, nativeDriver } from "#src/motion/timing.ts";
import { Person } from "#src/operator/Person.tsx";
import type { Look } from "#src/operator/scanner.ts";
import type { ScannedPlayer } from "#src/operator/station.ts";
import { useStepBack } from "#src/operator/use-step-back.ts";

/** What an operator is told: one word, who it was about, and what else counts. */
export type Result = Readonly<{
  look: Look;
  word: string;
  /** The word is a few digits, read from across a table. */
  digits?: boolean;
  player?: ScannedPlayer | null;
  /** The station or the session, then what is special about it: the first bonus, practice. */
  lines?: readonly string[];
}>;

/** Told by ground and by shape, never by colour alone (FR-924). A check, single or double, is for "counted" alone. */
const LOOKS: Readonly<Record<Look, Readonly<{ ground: string; tone: Tone; icon: LineIcon }>>> = {
  green: { ...c.result.counted, icon: "checkmark" },
  orange: { ...c.result.before, icon: "warning" },
  red: { ...c.result.refused, icon: "close" },
  lost: { ...c.result.lost, icon: "cloud-offline" },
};

/**
 * The sign lands on its ground. Only the sign moves: the ground and the word are full in the first frame, because a phone
 * that is busy starting its camera may begin a movement late, and an answer must never be there and not be seen.
 */
function useLanding() {
  const moves = useReduceMotion() === false;
  const [size] = useState(() => new Animated.Value(moves ? 0.7 : 1));
  useEffect(() => {
    if (!moves) {
      size.setValue(1);
      return;
    }
    const run = Animated.timing(size, {
      toValue: 1,
      duration: beat.arrive,
      easing: ease.settle,
      useNativeDriver: nativeDriver,
      isInteraction: false,
    });
    run.start();
    return () => run.stop();
  }, [moves, size]);
  return size;
}

/**
 * A scan that nobody answered has gone out again. Its room is there from the start, so the word above it does not move by
 * a hair.
 */
function Again({ look, checking }: Readonly<{ look: Look; checking: boolean | undefined }>) {
  const { t } = useI18n();
  if (look !== "lost" || checking === undefined) return null;
  return (
    <View style={s.again}>
      {checking ? (
        <>
          <SpinningCoin size={20} />
          <AppText variant="label" maxFontSizeMultiplier={1.4} style={s.line}>
            {t("crew.checking")}
          </AppText>
        </>
      ) : null}
    </View>
  );
}

/**
 * The answer to a scan, a handover or an award, over the whole screen. It stays until a different code is read or someone
 * taps (FR-924); a tap anywhere will do. Mount it anew for every answer, so the same one twice is seen twice. A scanner
 * says when it is `checking`: a scan without an answer goes out again under the word that says so.
 */
export function ResultCover({
  result,
  onClear,
  checking,
}: Readonly<{ result: Result; onClear: () => void; checking?: boolean }>) {
  const { height } = useWindowDimensions();
  const size = useLanding();
  useStepBack(onClear);
  const { ground, tone, icon } = LOOKS[result.look];
  const { digits = false, player = null, lines = [] } = result;
  return (
    <View
      accessibilityLiveRegion="assertive"
      accessibilityRole="alert"
      accessibilityViewIsModal
      style={[StyleSheet.absoluteFill, { backgroundColor: ground }]}
    >
      <OnTone tone={tone}>
        <Pressable accessibilityRole="button" onPress={onClear} style={s.cover}>
          <Animated.View style={{ transform: [{ scale: size }] }}>
            <Ionicons
              name={icon}
              size={height < 700 ? 116 : 140}
              color={tone === "night" ? c.cream : c.ink}
              aria-hidden
            />
          </Animated.View>
          <AppText
            variant="display"
            maxFontSizeMultiplier={1.2}
            style={[s.word, digits && s.digits]}
          >
            {result.word}
          </AppText>
          {player === null ? null : (
            <View style={s.person}>
              <Person player={player} />
            </View>
          )}
          {lines.map((line) => (
            <AppText key={line} variant="label" maxFontSizeMultiplier={1.4} style={s.line}>
              {line}
            </AppText>
          ))}
          <Again look={result.look} checking={checking} />
        </Pressable>
      </OnTone>
    </View>
  );
}

const s = StyleSheet.create({
  cover: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingVertical: 32,
    paddingHorizontal: 22,
  },
  word: { fontSize: 36, lineHeight: 52, textAlign: "center" },
  digits: { fontSize: 64, lineHeight: 80 },
  person: { marginTop: 14 },
  line: { fontSize: 17, lineHeight: 26, textAlign: "center" },
  again: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 40 },
});
