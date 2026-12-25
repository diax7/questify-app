import { EXPEDITION as c, type ProfileItem } from "@questify/shared";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { IDEA_ART } from "#src/art/meaning.ts";
import type { Me } from "#src/auth/player.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { ItemPreview } from "#src/questify/ItemPreview.tsx";
import { NamePlate } from "#src/questify/NamePlate.tsx";

/** The room of a title's plate, on a small phone a little less, and of a picture. */
const WIDE = 136;
const SHARE = 0.35;
const ROUND = 46;

/**
 * What waits at the next level, locked, with the number of the level on it (FR-416): the same thing at the same place in
 * the head of the road and of the profile. It never looks like something the player already wears.
 */
export function NextGift({
  item,
  level,
  me,
  onPress,
}: Readonly<{ item: ProfileItem; level: number; me: Me; onPress: () => void }>) {
  const { t, language } = useI18n();
  const window = useWindowDimensions();
  const plate = item.kind === "title";
  const name = item.name[language];
  const width = plate ? Math.min(WIDE, window.width * SHARE) : ROUND + 14;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [s.gift, plate && s.plate, { width }, pressed && s.pressed]}
    >
      {plate ? (
        <NamePlate name={name} lines={2} waits small />
      ) : (
        <View accessibilityRole="image" accessibilityLabel={name}>
          <ItemPreview item={item} me={me} size={ROUND} locked={false} />
        </View>
      )}
      <View
        accessibilityRole="image"
        accessibilityLabel={t("level.number", { level })}
        style={s.lock}
      >
        <Art name={IDEA_ART.locked} size={15} />
        <AppText variant="label" maxFontSizeMultiplier={1.2} style={s.number}>
          {String(level)}
        </AppText>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  gift: { alignItems: "center", paddingBottom: 3 },
  /** The plate is as wide as its room in either language, so it always stands on the same spot. */
  plate: { alignItems: "stretch", paddingHorizontal: 4, paddingBottom: 16 },
  pressed: { transform: [{ scale: 0.95 }] },
  lock: {
    position: "absolute",
    end: 0,
    bottom: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    height: 21,
    paddingStart: 5,
    paddingEnd: 7,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: "#8A6331",
    backgroundColor: "#24160A",
  },
  number: { color: c.gold, fontSize: 12, lineHeight: 17 },
});
