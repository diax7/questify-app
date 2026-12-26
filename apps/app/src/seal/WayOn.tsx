import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c, type Language, type Theme } from "@questify/shared";
import { Pressable, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { pictureKind, questArt } from "#src/art/meaning.ts";
import type { ArtName } from "#src/art/registry.ts";
import { AppText } from "#src/components/AppText.tsx";
import { useTone } from "#src/components/Tone.tsx";
import type { NamedQuest } from "#src/event/award.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { sounds } from "#src/platform/sound.ts";
import { useThemedStyles } from "#src/theme/theme.tsx";

/** How high the way on is, so its place can be kept free until it is known. */
export const WAY_HEIGHT = 64;

/** What a way on says: what to do, and where that leads, with its picture, wherever that has a name of its own. */
export type WayLook = Readonly<{ label: string; to?: Readonly<{ art: ArtName; title: string }> }>;

/** "Up next" with the picture and the name of that quest. */
export const toQuest = (label: string, quest: NamedQuest, language: Language): WayLook => ({
  label,
  to: { art: questArt(pictureKind(quest)).icon, title: textIn(quest.title, language) },
});

/**
 * The one way on at the foot of a moment: a plain word, or the place it leads to by picture and name. In the event's
 * colour on paper, in brass at night, where the green would disappear.
 */
export function WayOn({ label, to, onPress }: WayLook & Readonly<{ onPress: () => void }>) {
  const { rtl } = useI18n();
  const s = useThemedStyles(makeStyles);
  const night = useTone() === "night";
  const ink = night ? s.ink : s.light;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={to === undefined ? label : `${label}: ${to.title}`}
      onPress={() => {
        sounds.cue("tap");
        onPress();
      }}
      style={({ pressed }) => [s.way, night ? s.brass : s.action, pressed && s.pressed]}
    >
      {to === undefined ? (
        <AppText variant="label" style={[s.word, ink]}>
          {label}
        </AppText>
      ) : (
        <>
          <View style={s.disc}>
            <Art name={to.art} size={34} />
          </View>
          <View style={s.words}>
            <AppText variant="label" style={[s.over, night ? s.overInk : s.gold]}>
              {label}
            </AppText>
            <AppText variant="label" numberOfLines={2} style={[s.title, ink]}>
              {to.title}
            </AppText>
          </View>
          <Ionicons
            name={rtl ? "chevron-back" : "chevron-forward"}
            size={20}
            color={night ? c.ink : c.cream}
            aria-hidden
          />
        </>
      )}
    </Pressable>
  );
}

const makeStyles = (theme: Theme) => ({
  way: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    gap: 12,
    minHeight: WAY_HEIGHT,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    marginBottom: 3,
  },
  action: {
    backgroundColor: theme.colors.primaryAction,
    boxShadow: `0 3px 0 ${c.actionShadow}, 0 7px 14px #38261226`,
  },
  brass: { backgroundColor: c.gold, boxShadow: "0 3px 0 #A97B3B, 0 7px 14px #0000003D" },
  pressed: { transform: [{ translateY: 2 }, { scale: 0.985 }], boxShadow: "0 1px 0 #45311F35" },
  disc: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    backgroundColor: c.ivory,
  },
  words: { flex: 1 },
  word: { fontSize: 17, lineHeight: 25, textAlign: "center" as const, flexShrink: 1 },
  over: { fontSize: 13, lineHeight: 19 },
  title: { fontSize: 17, lineHeight: 24 },
  light: { color: theme.colors.onPrimaryAction },
  gold: { color: c.gold },
  ink: { color: c.ink },
  overInk: { color: "#5E3E16" },
});
