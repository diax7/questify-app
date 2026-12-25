import { StyleSheet, View } from "react-native";
import type { Me } from "#src/auth/player.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Avatar } from "#src/components/Avatar.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { Enter } from "#src/motion/Enter.tsx";
import { ItemPreview } from "#src/questify/ItemPreview.tsx";
import { NamePlate } from "#src/questify/NamePlate.tsx";
import { GAP, onPage, souvenirGrid } from "#src/story/souvenir-grid.ts";
import { souvenirSaid, type Souvenir } from "#src/story/story-view.ts";

/** What the player takes home: each as it looks on them, with its name and who gave it. */
export function StorySouvenirs({
  souvenirs,
  me,
  width,
}: Readonly<{ souvenirs: readonly Souvenir[]; me: Me; width: number }>) {
  const { language } = useI18n();
  const shown = onPage(souvenirs);
  const { size, column, plate } = souvenirGrid(
    shown.map(({ item }) => item.kind),
    width,
  );
  return (
    <View style={s.grid}>
      {shown.map((souvenir, index) => {
        const title = souvenir.item.kind === "title";
        return (
          <Enter key={souvenir.item.id} index={index + 2} from={0.7} rise={24}>
            <View
              accessible
              accessibilityLabel={souvenirSaid(souvenir, language)}
              style={[s.souvenir, title ? [s.title, { width: plate }] : { width: column }]}
            >
              {title ? (
                <Titled name={souvenir.name} me={me} size={shown.length === 1 ? size : 0} />
              ) : (
                <Worn souvenir={souvenir} me={me} size={size} />
              )}
              {souvenir.presentedBy === null ? null : (
                <AppText muted numberOfLines={2} style={[s.words, s.from]}>
                  {souvenir.presentedBy}
                </AppText>
              )}
            </View>
          </Enter>
        );
      })}
    </View>
  );
}

/** A title on its plate. Alone it stands under the player's own face, as they wear it; else that `size` is 0. */
const Titled = ({ name, me, size }: Readonly<{ name: string; me: Me; size: number }>) => (
  <>
    {size === 0 ? null : (
      <Avatar name={me.avatar} username={me.username} size={size} equipment={me.equipment} />
    )}
    <View style={size === 0 ? null : s.under}>
      <NamePlate name={name} lines={2} height={36} />
    </View>
  </>
);

/** A frame or a character on the player's own face, with its name. */
const Worn = ({
  souvenir: { item, name },
  me,
  size,
}: Readonly<{ souvenir: Souvenir; me: Me; size: number }>) => (
  <>
    <ItemPreview item={item} me={me} size={size} locked={false} />
    <AppText variant="label" numberOfLines={2} style={s.words}>
      {name}
    </AppText>
  </>
);

const s = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: GAP },
  souvenir: { alignItems: "center", gap: 6 },
  title: { flexGrow: 1, justifyContent: "center" },
  /** The plate hangs over the foot of the round. */
  under: { maxWidth: "100%", marginTop: -24 },
  words: { textAlign: "center" },
  from: { fontSize: 12, lineHeight: 17 },
});
