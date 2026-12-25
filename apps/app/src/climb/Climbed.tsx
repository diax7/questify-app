import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c, formatNumber } from "@questify/shared";
import { StyleSheet, View } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { Enter } from "#src/motion/Enter.tsx";

/** How wide the chip gets at most: two digits, their arrow and the air. A name beside it leaves this much. */
export const CLIMBED_WIDE = 42;

/** How many places the player came up since this phone last showed them. It pops up beside their own words, on light stone. */
export function Climbed({ places }: Readonly<{ places: number }>) {
  const { language } = useI18n();
  if (places <= 0) return null;
  return (
    <Enter rise={6} from={0.5}>
      <View style={s.chip} testID="climbed">
        <Ionicons name="caret-up" size={11} color={c.gleam} aria-hidden />
        <AppText variant="label" maxFontSizeMultiplier={1.2} style={s.number}>
          {formatNumber(places, language)}
        </AppText>
      </View>
    </Enter>
  );
}

const s = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    height: 20,
    paddingHorizontal: 6,
    borderRadius: 10,
    backgroundColor: c.pine,
  },
  number: { color: c.cream, fontSize: 12, lineHeight: 17, fontVariant: ["tabular-nums"] },
});
