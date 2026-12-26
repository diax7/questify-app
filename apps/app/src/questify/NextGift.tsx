import { EXPEDITION as c, type ProfileItem } from "@questify/shared";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { IDEA_ART } from "#src/art/meaning.ts";
import type { Me } from "#src/auth/player.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { ItemPreview } from "#src/questify/ItemPreview.tsx";
import { NamePlate } from "#src/questify/NamePlate.tsx";

type Gift = Readonly<{ item: ProfileItem; me: Me }>;

const ROUND = 46;
/** The room of a title's plate, on a small phone a little less: in the head of a page, and beside more words on a card. */
const HEAD = { wide: 136, share: 0.35 } as const;
const CARD = { wide: 100, share: 0.26 } as const;

function useLook({ kind }: ProfileItem, room: typeof HEAD | typeof CARD) {
  const window = useWindowDimensions();
  const plate = kind === "title";
  const width = plate ? Math.min(room.wide, window.width * room.share) : ROUND + 14;
  return [s.gift, plate && s.plate, { width }];
}

/** A title on its plate, or the player as they will look. */
function Thing({ item, me }: Gift) {
  const { language } = useI18n();
  const name = item.name[language];
  if (item.kind === "title") return <NamePlate name={name} lines={2} waits small />;
  return (
    <View accessibilityRole="image" accessibilityLabel={name}>
      <ItemPreview item={item} me={me} size={ROUND} locked={false} />
    </View>
  );
}

/** The level it waits at, on its padlock. */
function Lock({ level, children }: Readonly<{ level: number; children: ReactNode }>) {
  const { t } = useI18n();
  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={t("level.number", { level })}
      style={s.lock}
    >
      <Art name={IDEA_ART.locked} size={15} />
      {children}
    </View>
  );
}

/**
 * What waits at the next level, locked, with the number of the level on it (FR-416): the same thing at the same place in
 * the head of the road and of the profile. It never looks like something the player already wears.
 */
export function NextGift({
  level,
  onPress,
  ...gift
}: Gift & Readonly<{ level: number; onPress: () => void }>) {
  const look = useLook(gift.item, HEAD);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [look, pressed && s.pressed]}
    >
      <Thing {...gift} />
      <Lock level={level}>
        <AppText variant="label" maxFontSizeMultiplier={1.2} style={s.number}>
          {String(level)}
        </AppText>
      </Lock>
    </Pressable>
  );
}

/** The same on a card that leads to the road itself. */
export function GiftAhead({ level, ...gift }: Gift & Readonly<{ level: number }>) {
  return (
    <View style={useLook(gift.item, CARD)}>
      <Thing {...gift} />
      <Lock level={level}>
        <AppText variant="label" maxFontSizeMultiplier={1.2} style={s.number}>
          {String(level)}
        </AppText>
      </Lock>
    </View>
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
