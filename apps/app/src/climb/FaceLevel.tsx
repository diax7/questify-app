import { EXPEDITION as c } from "@questify/shared";
import { StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { crestArt } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";

/** How wide the crest is here, its width over its height, and the round for the number in its middle. */
const CREST = { wide: 25, shape: 0.9, round: 15 } as const;

/**
 * A player's level at the lower end of their picture, for a row without a score (FR-602): in a column of its own the
 * number would be read as one. Only the tips of the crest are seen around the number.
 */
export const FaceLevel = ({ level }: Readonly<{ level: number }>) => (
  <View aria-hidden testID="face-level" style={s.crest}>
    <Art name={crestArt(level)} size={CREST.wide} aspect={CREST.shape} style={s.fills} />
    <View style={s.round}>
      <AppText variant="label" maxFontSizeMultiplier={1} style={s.number}>
        {String(level)}
      </AppText>
    </View>
  </View>
);

const s = StyleSheet.create({
  crest: {
    position: "absolute",
    bottom: -4,
    end: -6,
    width: CREST.wide,
    height: CREST.wide / CREST.shape,
    alignItems: "center",
  },
  fills: { position: "absolute" },
  // The middle of the crest's own round lies a little under that of the picture.
  round: {
    position: "absolute",
    bottom: 5,
    width: CREST.round,
    height: CREST.round,
    borderRadius: CREST.round / 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: c.page,
  },
  number: {
    color: c.ink,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: -0.4,
    marginHorizontal: -CREST.round,
  },
});
