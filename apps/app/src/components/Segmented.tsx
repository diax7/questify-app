import { EXPEDITION as c } from "@questify/shared";
import { useEffect, useState } from "react";
import { Animated, Pressable, StyleSheet, View } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { useTone } from "#src/components/Tone.tsx";
import { beat, ease } from "#src/motion/timing.ts";
import { useReduceMotion } from "#src/motion/settings.ts";
import { sounds } from "#src/platform/sound.ts";

type Choice<Id extends string> = Readonly<{ id: Id; label: string }>;

/** Where the thumb stands, sliding to a new choice; it jumps without motion. `rests` is the last one it came to. */
function useThumb(index: number) {
  const moves = useReduceMotion() === false;
  const [place] = useState(() => new Animated.Value(index));
  const [rests, setRests] = useState(index);
  useEffect(() => {
    if (!moves) {
      place.setValue(index);
      setRests(index);
      return;
    }
    const run = Animated.timing(place, {
      toValue: index,
      duration: beat.arrive,
      easing: ease.out,
      // It moves by a share of the width, which only the layout engine can do.
      useNativeDriver: false,
      isInteraction: false,
    });
    run.start(({ finished }) => {
      if (finished) setRests(index);
    });
    return () => run.stop();
  }, [index, moves, place]);
  return { place, rests };
}

/** Two to four views of the same thing, one chosen. The thumb slides, so a person sees what changed. */
export function Segmented<Id extends string>({
  choices,
  chosen,
  onChoose,
  label,
}: Readonly<{
  choices: readonly Choice<Id>[];
  chosen: Id;
  onChoose: (id: Id) => void;
  /** Names the group for a screen reader. */
  label: string;
}>) {
  const { place, rests } = useThumb(
    Math.max(
      0,
      choices.findIndex((choice) => choice.id === chosen),
    ),
  );
  const night = useTone() === "night";
  const share = 100 / choices.length;
  const slide = place.interpolate({ inputRange: [0, 1], outputRange: ["0%", `${share}%`] });
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={label}
      style={[s.track, night && s.atNight]}
    >
      <View pointerEvents="none" style={s.inner}>
        <Animated.View style={[s.thumb, { width: `${share}%`, start: slide }]} />
      </View>
      {choices.map((choice, index) => {
        const selected = choice.id === chosen;
        return (
          <Pressable
            key={choice.id}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            aria-selected={selected}
            onPress={() => {
              if (selected) return;
              sounds.cue("tap");
              onChoose(choice.id);
            }}
            style={[s.choice, selected && rests === index && s.held]}
          >
            <AppText
              variant="label"
              maxFontSizeMultiplier={1.4}
              numberOfLines={1}
              style={[s.word, night && s.dim, selected && s.on]}
            >
              {choice.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  track: {
    flexDirection: "row",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: c.rule,
    backgroundColor: c.page,
    padding: 3,
  },
  // Over a painted night it stays readable whatever lies behind it.
  atNight: { backgroundColor: "#0B1A12D9", borderColor: "#E8BC7047" },
  inner: { position: "absolute", top: 3, bottom: 3, left: 3, right: 3 },
  thumb: {
    position: "absolute",
    top: 0,
    bottom: 0,
    borderRadius: 13,
    backgroundColor: c.pine,
    boxShadow: "0 2px 5px #0D392F40",
  },
  choice: { flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center" },
  // The word lies on the thumb, which is no part of its button: at rest the button is of the same colour itself.
  held: { borderRadius: 13, backgroundColor: c.pine },
  word: { color: c.shade, textAlign: "center" },
  dim: { color: c.sand },
  on: { color: c.cream },
});
