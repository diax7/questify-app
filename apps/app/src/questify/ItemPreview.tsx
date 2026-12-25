import type { ProfileItem } from "@questify/shared";
import { StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { IDEA_ART } from "#src/art/meaning.ts";
import type { Me } from "#src/auth/player.tsx";
import { Avatar } from "#src/components/Avatar.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { dressed } from "#src/questify/dress.ts";
import { NamePlate } from "#src/questify/NamePlate.tsx";

/**
 * An item as it will look on the player: a frame or a character on their own face, a title on its brass plate, which says
 * the title already. A locked item is faded, a plate dull, with a padlock on its corner. Decorative: the card carries the
 * spoken label.
 */
export function ItemPreview({
  item,
  me,
  size,
  locked,
}: Readonly<{ item: ProfileItem; me: Me; size: number; locked: boolean }>) {
  const { language } = useI18n();
  const title = item.kind === "title";
  // On a plate the padlock hangs over the corner, off the words.
  const hang = title ? -size * 0.18 : -2;
  return (
    <View aria-hidden style={s.slot}>
      <View style={[s.shrink, locked && !title && s.faded]}>
        {title ? (
          <NamePlate name={item.name[language]} lines={2} waits={locked} />
        ) : (
          <Avatar
            name={me.avatar}
            username={me.username}
            size={size}
            equipment={dressed(me.equipment, [item])}
          />
        )}
      </View>
      {locked ? (
        <Art
          name={IDEA_ART.locked}
          size={size * 0.42}
          style={[s.padlock, { bottom: hang, end: hang }]}
        />
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  slot: { flexShrink: 1, maxWidth: 150, alignItems: "center", justifyContent: "center" },
  shrink: { flexShrink: 1, maxWidth: "100%" },
  faded: { opacity: 0.4 },
  padlock: { position: "absolute" },
});
