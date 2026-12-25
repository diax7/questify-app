import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c, type DailyLanguage } from "@questify/shared";
import { StyleSheet, View } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { tileLetter } from "#src/daily/keyboard.ts";
import { FACES, SIGNS, type Look } from "#src/daily/tiles.ts";

/** A golden edge with its light around it. */
const LIGHT = `0 0 0 2px ${c.gold}, 0 0 18px 2px #E8BC7099`;

/**
 * One letter as a small tile of the game: its face says by colour, and by a sign in its corner, where the letter belongs.
 * It stands alone, so an Arabic letter shows its isolated form. Decorative: the row around it says it in words.
 */
export function LetterTile({
  letter,
  language,
  look,
  size,
  rim,
}: Readonly<{
  letter: string;
  language: DailyLanguage;
  look: Look;
  size: number;
  /** It belongs to the word that was found, or to one that was not taken, with the red edge of any field like that. */
  rim?: "found" | "refused" | undefined;
}>) {
  const { ground, edge, ink } = FACES[look];
  const type = Math.round(size * 0.5);
  const wood = `inset 0 1px 0 #FFFFFF59, inset 0 -${Math.max(2, Math.round(size * 0.06))}px 0 ${edge}`;
  return (
    <View
      style={[
        s.tile,
        {
          width: size,
          height: size,
          borderRadius: Math.round(size * 0.2),
          backgroundColor: ground,
          boxShadow: `${wood}, ${rim === "found" ? LIGHT : "0 2px 4px #1B0F0566"}`,
        },
        rim === "refused" && s.refused,
      ]}
    >
      <AppText
        variant="display"
        maxFontSizeMultiplier={1}
        style={[s.letter, { fontSize: type, lineHeight: Math.round(type * 1.5), color: ink }]}
      >
        {tileLetter(language, letter)}
      </AppText>
      {look === "typed" ? null : (
        <Ionicons
          name={SIGNS[look].sign}
          size={Math.max(9, Math.round(size * 0.22))}
          color={ink}
          style={s.sign}
          aria-hidden
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  tile: { alignItems: "center", justifyContent: "center" },
  refused: { borderWidth: 2, borderColor: c.error },
  letter: { textAlign: "center", letterSpacing: 0 },
  sign: { position: "absolute", top: 3, end: 3, opacity: 0.85 },
});
