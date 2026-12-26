import { EXPEDITION as c, type Equipment, type Language, type LockerEntry } from "@questify/shared";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { IDEA_ART } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Avatar } from "#src/components/Avatar.tsx";
import { PresentedBy } from "#src/event/PresentedBy.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import type { Translate } from "#src/i18n/words.ts";
import { sounds } from "#src/platform/sound.ts";
import { dressed } from "#src/questify/dress.ts";
import { NamePlate } from "#src/questify/NamePlate.tsx";
import { isTheirs, itemOf, type Kind, type Thing } from "#src/screens/locker-shelf.ts";

/** The face a thing is shown on: the player's own, as it stands on the stage. */
type Face = Readonly<{ name: string; username: string; equipment: Equipment }>;

export function nameOf(thing: Thing, t: Translate, language: Language): string {
  if (thing.what === "starter")
    return t(thing.avatar === "explorer-hat" ? "avatar.explorerHat" : `avatar.${thing.avatar}`);
  return itemOf(thing)?.name[language] ?? t("locker.clear");
}

function sourceOf({ source }: LockerEntry, t: Translate, language: Language): string {
  switch (source.kind) {
    case "level":
      return t("level.number", { level: source.level });
    case "event":
      return source.event.name[language];
    case "achievement":
      return source.achievement.name[language];
    default:
      return "Questify";
  }
}

/** Where it came from, or where it waits: a level, an achievement, an event. Nothing for what everybody has. */
function placeOf(thing: Thing, t: Translate, language: Language): string | null {
  switch (thing.what) {
    case "own":
      return sourceOf(thing.entry, t, language);
    case "level":
      return t("level.number", { level: thing.level });
    case "achievement":
      return thing.reward.name[language];
    default:
      return null;
  }
}

type Shown = Readonly<{ kind: Kind; thing: Thing; face: Face; size: number }>;

/** A character or a frame on the player's own face. */
function OnFace({ kind, thing, face, size }: Shown) {
  const item = itemOf(thing);
  // A character stands alone, so its picture is not made small by the frame somebody wears.
  const worn = kind === "character" ? undefined : { ...face.equipment, [kind]: null };
  return (
    <Avatar
      name={thing.what === "starter" ? thing.avatar : face.name}
      username={face.username}
      size={size}
      equipment={item === null ? worn : dressed(worn, [item])}
    />
  );
}

/** A title on its plate, a dull one while it waits; "none" has only its word. */
function OnPlate({ thing }: Pick<Shown, "thing">) {
  const { t, language } = useI18n();
  const name = nameOf(thing, t, language);
  if (itemOf(thing) !== null)
    return <NamePlate name={name} lines={2} height={34} waits={!isTheirs(thing)} />;
  return (
    <View style={s.bare}>
      <AppText variant="label" style={s.name}>
        {name}
      </AppText>
    </View>
  );
}

/** The thing as it will look on this player, with a padlock where it still waits. */
function Picture(shown: Shown) {
  const { t } = useI18n();
  const { kind, thing } = shown;
  const locked = !isTheirs(thing);
  const plate = kind === "title";
  return (
    <View style={s.picture}>
      <View style={[s.whole, locked && !plate && s.dim]}>
        {plate ? <OnPlate thing={thing} /> : <OnFace {...shown} />}
      </View>
      {locked ? (
        <View
          accessibilityRole="image"
          accessibilityLabel={t("me.locked")}
          style={plate ? s.hung : s.padlock}
        >
          <Art name={IDEA_ART.locked} size={27} />
        </View>
      ) : null}
    </View>
  );
}

/** In the corner: the one that is worn, or that a thing is new. */
function Corner({ on, fresh }: Readonly<{ on: boolean; fresh: boolean }>) {
  const { t } = useI18n();
  if (on)
    return (
      <View style={s.check}>
        <Ionicons name="checkmark-circle" size={23} color={c.pine} aria-hidden />
      </View>
    );
  return fresh ? (
    <View style={s.fresh}>
      <AppText variant="label" maxFontSizeMultiplier={1.2} style={s.freshWord}>
        {t("me.new")}
      </AppText>
    </View>
  ) : null;
}

/** Said by a screen reader, on a phone and in the browser. */
const CHOSEN = { accessibilityState: { selected: true }, "aria-current": true } as const;

/** One thing on the shelf: a tap puts it on, or holds it up where it still waits. */
export function LockerTile({
  kind,
  thing,
  face,
  width,
  size,
  on,
  held,
  fresh,
  onPress,
}: Readonly<{
  kind: Kind;
  thing: Thing;
  face: Face;
  width: number;
  size: number;
  /** It is worn, saved or not. */
  on: boolean;
  /** It stands on the stage for a look. */
  held: boolean;
  fresh: boolean;
  onPress: () => void;
}>) {
  const { t, language } = useI18n();
  const place = placeOf(thing, t, language);
  const sponsor =
    thing.what === "own" && thing.entry.source.kind === "event"
      ? thing.entry.source.presentedBy
      : null;
  return (
    <Pressable
      accessibilityRole="button"
      {...(on || held ? CHOSEN : {})}
      onPress={() => {
        sounds.cue("tap");
        onPress();
      }}
      style={({ pressed }) => [s.tile, { width }, on && s.on, held && s.held, pressed && s.pressed]}
    >
      <Picture kind={kind} thing={thing} face={face} size={size} />
      {/* A plate says its title itself. */}
      {kind === "title" ? null : (
        <View style={s.named}>
          <AppText variant="label" style={s.name}>
            {nameOf(thing, t, language)}
          </AppText>
        </View>
      )}
      {place === null ? null : (
        <AppText muted style={s.place}>
          {place}
        </AppText>
      )}
      {sponsor === null ? null : <PresentedBy sponsor={sponsor} small />}
      <Corner on={on} fresh={fresh} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  tile: {
    alignItems: "center",
    gap: 2,
    paddingTop: 11,
    paddingBottom: 9,
    paddingHorizontal: 7,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: "transparent",
    backgroundColor: c.ivory,
    boxShadow: "0 1px 0 1px #DBBE8F8C, 0 3px 8px #5A3A1414",
  },
  on: { borderColor: c.pine },
  held: { borderColor: c.gold, backgroundColor: c.cream },
  pressed: { transform: [{ scale: 0.96 }] },
  picture: { alignItems: "center", justifyContent: "center", maxWidth: "100%", marginBottom: 3 },
  whole: { maxWidth: "100%" },
  dim: { opacity: 0.45 },
  padlock: { position: "absolute", bottom: -5, end: -7 },
  hung: { position: "absolute", bottom: -13, end: -5 },
  bare: { minHeight: 34, justifyContent: "center" },
  name: { fontSize: 14, lineHeight: 20, textAlign: "center" },
  // Room for two lines, so a row is as high in one language as in the other.
  named: { minHeight: 40, justifyContent: "center" },
  place: { fontSize: 12.5, lineHeight: 18, textAlign: "center" },
  check: { position: "absolute", top: 3, end: 3, borderRadius: 12, backgroundColor: c.ivory },
  fresh: {
    position: "absolute",
    top: 5,
    end: 5,
    borderRadius: 10,
    paddingHorizontal: 7,
    backgroundColor: c.gleam,
  },
  freshWord: { color: c.ink, fontSize: 12, lineHeight: 18 },
});
