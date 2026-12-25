import { EXPEDITION as c } from "@questify/shared";
import { useEffect, useRef, useState } from "react";
import { Animated, StyleSheet, TextInput, View } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { CODE_LENGTH } from "#src/auth/code-entry.ts";
import { Directed } from "#src/i18n/Directed.tsx";
import { useSwing } from "#src/motion/Breathe.tsx";
import { useReduceMotion } from "#src/motion/settings.ts";
import { beat, ease, nativeDriver } from "#src/motion/timing.ts";

/** `wrong`: the digits that were refused still stand there, ready to be typed over. */
type Tone = "typing" | "checking" | "wrong";

/** A light that runs along the boxes while the server checks the code: from 0, before the first, to 1, past the last. */
function useRunningLight(runs: boolean): Animated.Value {
  const moves = useReduceMotion() === false && runs;
  const [light] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!moves) {
      light.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.timing(light, {
        toValue: 1,
        duration: beat.turn,
        easing: ease.even,
        useNativeDriver: nativeDriver,
        isInteraction: false,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [moves, light]);
  return light;
}

/** The place for the next digit, with a mark that comes and goes like the caret of any field: before one that stands. */
function Caret({ before }: Readonly<{ before: boolean }>) {
  const swing = useSwing(true, beat.reveal);
  const opacity = swing.interpolate({ inputRange: [0, 1], outputRange: [1, 0.15] });
  return <Animated.View style={[s.caret, before && s.before, { opacity }]} />;
}

function Box({
  digit,
  next,
  index,
  tone,
  light,
}: Readonly<{ digit: string; next: boolean; index: number; tone: Tone; light: Animated.Value }>) {
  const at = (index + 0.5) / CODE_LENGTH;
  const glow = light.interpolate({
    inputRange: [Math.max(0, at - 0.2), at, Math.min(1, at + 0.3)],
    outputRange: [0, 1, 0],
    extrapolate: "clamp",
  });
  const wrong = tone === "wrong";
  return (
    <View
      style={[
        s.box,
        digit !== "" && s.filled,
        next && s.next,
        tone === "checking" && s.checking,
        wrong && s.wrong,
      ]}
    >
      <Animated.View style={[s.glow, { opacity: glow }]} />
      {next ? <Caret before={digit !== ""} /> : null}
      {digit === "" ? null : (
        <View style={wrong && s.chosen}>
          <AppText variant="label" maxFontSizeMultiplier={1.2} style={s.digit}>
            {digit}
          </AppText>
        </View>
      )}
    </View>
  );
}

/**
 * Six boxes for a code, left to right in both languages. One real field lies over them, so typing, pasting, the phone's
 * own suggestion and a screen reader all find what they know.
 */
export function CodeBoxes({
  label,
  digits,
  onType,
  onSubmit,
  tone,
}: Readonly<{
  label: string;
  digits: string;
  onType: (text: string) => void;
  onSubmit: () => void;
  tone: Tone;
}>) {
  const [here, setHere] = useState(false);
  const light = useRunningLight(tone === "checking");
  const field = useRef<TextInput>(null);
  const at = tone === "wrong" ? 0 : digits.length;
  // Also after a tap on "Confirm", which took the keyboard away in a browser.
  useEffect(() => {
    if (tone === "wrong") field.current?.focus();
  }, [tone]);
  return (
    <Directed direction="ltr" style={s.row}>
      {Array.from({ length: CODE_LENGTH }, (_, index) => (
        <Box
          key={index}
          index={index}
          digit={digits[index] ?? ""}
          next={here && tone !== "checking" && index === at}
          tone={tone}
          light={light}
        />
      ))}
      <TextInput
        ref={field}
        accessibilityLabel={label}
        autoFocus
        value={digits}
        // While a code is checked nothing changes in it. The field stays open, so the keyboard is there after a wrong one.
        onChangeText={tone === "checking" ? undefined : onType}
        onSubmitEditing={onSubmit}
        onFocus={() => setHere(true)}
        onBlur={() => setHere(false)}
        keyboardType="number-pad"
        inputMode="numeric"
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        caretHidden
        style={s.field}
      />
    </Directed>
  );
}

const s = StyleSheet.create({
  row: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
    alignSelf: "center",
    width: "100%",
    maxWidth: 372,
  },
  box: {
    flex: 1,
    height: 60,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: c.edge,
    backgroundColor: c.ivory,
    overflow: "hidden",
  },
  filled: { borderColor: c.brassInk },
  next: { borderColor: c.pine, borderWidth: 2 },
  checking: { borderColor: c.gold },
  wrong: { borderColor: c.error },
  // As marked text looks: what is typed next takes its place.
  chosen: { paddingHorizontal: 5, borderRadius: 7, backgroundColor: `${c.error}2B` },
  glow: { position: "absolute", top: 0, bottom: 0, start: 0, end: 0, backgroundColor: c.gleam },
  digit: { fontSize: 27, lineHeight: 36 },
  caret: { width: 2, height: 26, borderRadius: 1, backgroundColor: c.pine },
  before: { position: "absolute", start: 7, backgroundColor: c.error },
  // Seen by nobody and still a field: an iPhone passes touches by what is fully clear.
  field: {
    position: "absolute",
    top: 0,
    bottom: 0,
    start: 0,
    end: 0,
    opacity: 0.02,
    color: "transparent",
    fontSize: 16,
  },
});
