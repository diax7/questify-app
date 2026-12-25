import { EMPTY_EQUIPMENT, type ProfileItem } from "@questify/shared";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { IDEA_ART } from "#src/art/meaning.ts";
import type { Me } from "#src/auth/player.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Avatar } from "#src/components/Avatar.tsx";
import { avatarLook } from "#src/components/avatar-look.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { Enter } from "#src/motion/Enter.tsx";
import { NamePlate } from "#src/questify/NamePlate.tsx";
import { EMPTY } from "#src/story/keepsake.ts";
import { GAP, onPage, souvenirGrid } from "#src/story/souvenir-grid.ts";
import { souvenirSaid, type Souvenir } from "#src/story/story-view.ts";

/** What the player takes home, as one collection: the rounds with their names, and the titles in the middle below. */
export function StorySouvenirs({
  souvenirs,
  me,
  room,
}: Readonly<{
  souvenirs: readonly Souvenir[];
  me: Me;
  /** The sky they have. */
  room: Readonly<{ width: number; high: number }>;
}>) {
  const { rounds, plates } = onPage(souvenirs);
  const { size, column } = souvenirGrid(rounds, room);
  const hung = rounds.map((souvenir, index) => (
    <Won key={souvenir.item.id} souvenir={souvenir} index={index} wide={column}>
      <Round item={souvenir.item} me={me} size={size} />
      <AppText variant="label" numberOfLines={2} style={s.words}>
        {souvenir.name}
      </AppText>
    </Won>
  ));
  const under = plates.map((souvenir, index) => (
    <Won key={souvenir.item.id} souvenir={souvenir} index={rounds.length + index} wide={room.width}>
      <Titled name={souvenir.name} me={me} size={souvenirs.length === 1 ? size : 0} />
    </Won>
  ));
  return (
    <View style={s.collection}>
      {hung.length === 0 ? null : <View style={s.row}>{hung}</View>}
      {under.length === 0 ? null : <View style={s.row}>{under}</View>}
    </View>
  );
}

/** One souvenir and who gave it; they come one after the other. */
function Won({
  souvenir,
  index,
  wide,
  children,
}: Readonly<{ souvenir: Souvenir; index: number; wide: number; children: ReactNode }>) {
  const { language } = useI18n();
  const { item, presentedBy } = souvenir;
  return (
    <Enter index={index + 2} from={0.7} rise={24}>
      <View
        accessible
        accessibilityLabel={souvenirSaid(souvenir, language)}
        style={[s.souvenir, item.kind === "title" ? { maxWidth: wide } : { width: wide }]}
      >
        {children}
        {presentedBy === null ? null : (
          <AppText muted numberOfLines={2} style={[s.words, s.from]}>
            {presentedBy}
          </AppText>
        )}
      </View>
    </Enter>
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

/** A character by itself in its round, and a frame round a ground that takes no eye from its work. */
function Round({ item, me, size }: Readonly<{ item: ProfileItem; me: Me; size: number }>) {
  const { avatar, username } = me;
  const worn = { ...EMPTY_EQUIPMENT, [item.kind]: item };
  if (item.kind === "character")
    return <Avatar name={avatar} username={username} size={size} equipment={worn} />;
  const { frame, round } = avatarLook(avatar, username, size, worn);
  const ground = { width: round, height: round, borderRadius: round / 2 };
  return (
    <View aria-hidden style={[s.middle, { width: size, height: size }]}>
      <View style={[s.middle, s.ground, ground]}>
        {frame === null ? <Art name={IDEA_ART.questify} size={round * EMPTY.tall} /> : null}
      </View>
      {frame === null ? null : <Art name={frame} size={size} style={s.frame} />}
    </View>
  );
}

const s = StyleSheet.create({
  collection: { alignItems: "center", gap: GAP },
  row: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: GAP },
  souvenir: { alignItems: "center", gap: 6 },
  /** The plate hangs over the foot of the round. */
  under: { maxWidth: "100%", marginTop: -24 },
  // On a small phone the last names stand before the painted lanterns.
  words: {
    textAlign: "center",
    textShadowColor: "#03110BE0",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 8,
  },
  from: { fontSize: 12, lineHeight: 17 },
  middle: { alignItems: "center", justifyContent: "center" },
  ground: {
    backgroundColor: EMPTY.ground,
    borderWidth: 1,
    borderColor: EMPTY.edge,
    boxShadow: "inset 0 5px 12px #02080599",
  },
  frame: { position: "absolute", top: 0, start: 0 },
});
