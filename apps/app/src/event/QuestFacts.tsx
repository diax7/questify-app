import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c, formatNumber } from "@questify/shared";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import type { LineIcon } from "#src/components/Row.tsx";
import { useTone } from "#src/components/Tone.tsx";
import type { Quest } from "#src/event/quests-api.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";

/**
 * One small fact with its line icon: a pin for where something is, a clock for how long it takes, an hourglass for until
 * when.
 */
export function Fact({
  icon,
  words,
  said,
  gives = false,
  whole = false,
}: Readonly<{
  icon: LineIcon;
  words: string;
  said?: string;
  /** It gets shorter first when the line is full. */
  gives?: boolean;
  /** Never cut: what does not fit one line goes on in the next. */
  whole?: boolean;
}>) {
  const ink = useTone() === "night" ? c.sand : c.shade;
  const shrinks = (gives || whole) && s.gives;
  return (
    <View style={[s.fact, shrinks]}>
      <Ionicons name={icon} size={15} color={ink} aria-hidden />
      <AppText
        muted
        numberOfLines={whole ? 0 : 1}
        accessibilityLabel={said}
        style={[s.words, { color: ink }, shrinks]}
      >
        {words}
      </AppText>
    </View>
  );
}

/** How long a quest takes. */
function Takes({ minutes: count }: Readonly<{ minutes: number }>) {
  const { t, language } = useI18n();
  const minutes = formatNumber(count, language);
  return (
    <Fact
      icon="time-outline"
      words={t("town.minutes", { minutes })}
      said={t("town.minutesSaid", { minutes })}
    />
  );
}

/**
 * Where a quest is and how long it takes (R29, FR-221): a pin and a clock with their words. On the trail they keep to one
 * line. With `whole` a long place is never cut and what does not fit goes on in the next line, together with `children`:
 * what else belongs there. Nothing when there is nothing to say.
 */
export function QuestFacts({
  quest,
  whole,
  children,
}: Readonly<{
  quest: Pick<Quest, "placeName" | "minutes">;
  whole?: boolean;
  children?: ReactNode;
}>) {
  const { language } = useI18n();
  const place = quest.placeName === null ? "" : textIn(quest.placeName, language);
  if (place === "" && quest.minutes === null && !children) return null;
  return (
    <View style={[s.line, whole && s.lines]}>
      {place === "" ? null : (
        <Fact icon="location-outline" words={place} gives whole={whole === true} />
      )}
      {quest.minutes === null ? null : <Takes minutes={quest.minutes} />}
      {children}
    </View>
  );
}

const s = StyleSheet.create({
  line: { flexDirection: "row", alignItems: "center", gap: 12 },
  lines: { flexWrap: "wrap", rowGap: 2 },
  fact: { flexDirection: "row", alignItems: "center", gap: 4 },
  gives: { flexShrink: 1 },
  words: { fontSize: 13, lineHeight: 20 },
});
