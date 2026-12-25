import { EXPEDITION as c } from "@questify/shared";
import { useCallback, useEffect, useRef } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { Segmented } from "#src/components/Segmented.tsx";
import { PAGE } from "#src/event/stage.ts";
import { sounds } from "#src/platform/sound.ts";

type Choice<Id extends string> = Readonly<{ id: Id; label: string }>;

/** Two to four short words share the width; more, or longer ones, slide. */
const sharesWidth = (choices: readonly Choice<string>[], room: number, words: number): boolean =>
  choices.length <= 4 &&
  choices.every(({ label }) => label.length * 8 * words + 12 <= room / choices.length);

/** Brings the chosen one into the row, such as a map a link has opened. */
function useInRow(chosen: string) {
  const row = useRef<ScrollView>(null);
  const chips = useRef(new Map<string, View>());
  const places = useRef(new Map<string, number>());
  const show = useCallback((id: string) => {
    if (Platform.OS === "web") {
      const chip = chips.current.get(id) as unknown as Partial<Element> | undefined;
      chip?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
      return;
    }
    // Before it is laid out nobody knows where it is, and the row's own zero is its far end in Arabic.
    const x = places.current.get(id);
    if (x !== undefined) row.current?.scrollTo({ x: Math.max(0, x - PAGE * 2) });
  }, []);
  useEffect(() => show(chosen), [chosen, show]);
  const laid = (id: string, x: number) => {
    const first = !places.current.has(id);
    places.current.set(id, x);
    if (first && id === chosen && Platform.OS !== "web") show(id);
  };
  return { row, chips: chips.current, laid };
}

/**
 * One of several views of the same thing (PE-23): beside each other while their names fit, else a row that slides. One
 * thing alone is nothing to choose from. It stands in a page with `PAGE` of air at its sides.
 */
export function Choices<Id extends string>({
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
  const { width, fontScale } = useWindowDimensions();
  if (choices.length < 2) return null;
  const shown = { choices, chosen, onChoose, label };
  const room = Math.min(width, 820) - PAGE * 2;
  return sharesWidth(choices, room, Math.min(fontScale, 1.4)) ? (
    <Segmented {...shown} />
  ) : (
    <Sliding {...shown} />
  );
}

function Sliding<Id extends string>({
  choices,
  chosen,
  onChoose,
  label,
}: Parameters<typeof Choices<Id>>[0]) {
  const { row, chips, laid } = useInRow(chosen);
  return (
    <ScrollView
      ref={row}
      horizontal
      showsHorizontalScrollIndicator={false}
      style={s.slides}
      contentContainerStyle={s.inside}
    >
      <View accessibilityRole="tablist" accessibilityLabel={label} style={s.row}>
        {choices.map(({ id, label: name }) => {
          const selected = id === chosen;
          return (
            <Pressable
              key={id}
              ref={(chip) => {
                if (chip === null) chips.delete(id);
                else chips.set(id, chip);
              }}
              onLayout={({ nativeEvent }) => laid(id, nativeEvent.layout.x)}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              aria-selected={selected}
              onPress={() => {
                if (selected) return;
                sounds.cue("tap");
                onChoose(id);
              }}
              style={({ pressed }) => [s.chip, selected && s.chosen, pressed && s.pressed]}
            >
              <AppText
                variant="label"
                maxFontSizeMultiplier={1.4}
                style={[s.word, selected && s.on]}
              >
                {name}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}

/** What a browser's own elements can do beside the parts of a view. */
type Element = { scrollIntoView: (how: Readonly<{ block: string; inline: string }>) => void };

const s = StyleSheet.create({
  slides: { marginHorizontal: -PAGE, flexGrow: 0 },
  inside: { paddingHorizontal: PAGE, paddingBottom: 2 },
  row: { flexDirection: "row", gap: 8 },
  chip: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 16,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: c.rule,
    backgroundColor: c.ivory,
  },
  chosen: { backgroundColor: c.pine, borderColor: c.pine },
  pressed: { transform: [{ scale: 0.97 }] },
  word: { fontSize: 15, lineHeight: 22 },
  on: { color: c.cream },
});
