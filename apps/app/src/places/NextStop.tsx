import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c, joinList } from "@questify/shared";
import { Pressable, StyleSheet, View } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { OnTone } from "#src/components/Tone.tsx";
import { Fact } from "#src/event/QuestFacts.tsx";
import type { Quest } from "#src/event/quests-api.ts";
import { openWay } from "#src/event/ways.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";

/**
 * The next stop in the wood under the map: which quest, and where to walk. It wears the brass of its lantern on the map,
 * and opens the quest.
 */
export function NextStop({
  quest,
  place,
  eventId,
}: Readonly<{ quest: Quest; place: string; eventId: string }>) {
  const { language, rtl } = useI18n();
  const title = textIn(quest.title, language);
  return (
    <OnTone tone="paper">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={joinList(
          [title, place].filter((words) => words !== ""),
          language,
        )}
        onPress={() => openWay("quest", eventId, quest.id)}
        style={({ pressed }) => [s.sign, pressed && s.pressed]}
      >
        <View style={s.words}>
          <AppText variant="label" style={s.title}>
            {title}
          </AppText>
          {place === "" ? null : <Fact icon="location-outline" words={place} whole />}
        </View>
        <Ionicons
          name={rtl ? "chevron-back" : "chevron-forward"}
          size={16}
          color={c.leather}
          aria-hidden
        />
      </Pressable>
    </OnTone>
  );
}

const s = StyleSheet.create({
  sign: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 6,
    paddingStart: 12,
    paddingEnd: 8,
    borderRadius: 12,
    borderWidth: 2.5,
    borderColor: c.gold,
    backgroundColor: c.ivory,
    boxShadow: "0 3px 8px #1A0D0573",
  },
  pressed: { transform: [{ scale: 0.98 }] },
  words: { flex: 1, minWidth: 0 },
  title: { fontSize: 15, lineHeight: 22 },
});
