import { EXPEDITION as c } from "@questify/shared";
import { StyleSheet, View } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { daysText } from "#src/event/when.ts";
import { leafOf } from "#src/explore/day-leaf.ts";
import type { ListedEvent } from "#src/explore/public-events.ts";
import { useI18n } from "#src/i18n/provider.tsx";

/** The type of the days by how many signs they are: "2", "2–4", "23–26". */
const sizeOf = (days: string) => (days.length > 3 ? 16 : days.length > 2 ? 20 : 22);

/** The leaf of a calendar: the month on its band, and under it the days an event runs. A screen reader says them in full. */
export function DayLeaf({
  event,
}: Readonly<{ event: Pick<ListedEvent, "startsAt" | "endsAt" | "timezone"> }>) {
  const { language } = useI18n();
  const leaf = leafOf(event, language);
  if (leaf === null) return null;
  return (
    <View accessibilityLabel={daysText(event, language)} style={s.leaf}>
      <View style={s.band}>
        <AppText variant="label" numberOfLines={1} maxFontSizeMultiplier={1.2} style={s.month}>
          {leaf.month}
        </AppText>
      </View>
      <AppText
        variant="title"
        numberOfLines={1}
        maxFontSizeMultiplier={1.1}
        style={[s.days, { fontSize: sizeOf(leaf.days) }]}
      >
        {leaf.days}
      </AppText>
    </View>
  );
}

const s = StyleSheet.create({
  leaf: {
    width: 60,
    overflow: "hidden",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.rule,
    backgroundColor: c.cream,
    boxShadow: "0 2px 5px #81572026",
  },
  band: { alignItems: "center", paddingHorizontal: 4, backgroundColor: c.pine },
  month: { color: c.cream, fontSize: 13, lineHeight: 21 },
  days: {
    paddingVertical: 2,
    textAlign: "center",
    lineHeight: 30,
    letterSpacing: 0,
    color: c.ink,
  },
});
