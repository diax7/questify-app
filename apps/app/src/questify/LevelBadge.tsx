import { EXPEDITION as c } from "@questify/shared";
import { StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { crestArt } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";
import { OnTone } from "#src/components/Tone.tsx";

/** Under this the number on it could no longer be read, or would not fit its round. */
const LEAST = 30;
/** The crest's width over its height, where the middle of its light round lies from the top, and how wide that is. */
const SHAPE = 0.9;
const MIDDLE = 0.548;
const ROUND = 0.4;

/**
 * A player's Questify level on its crest, beside a name on event rankings, the podium and profiles (T-404d, ADR-766).
 * Purely cosmetic: it gives no advantage inside an event. `size` is its width; it is never drawn too small to read, and
 * the round under the number is its own, so the number can be read before the picture has come, on a dark page too.
 * Decorative to a screen reader, because the row or the profile text around it already says "Level n".
 */
export function LevelBadge({ level, size = LEAST }: Readonly<{ level: number; size?: number }>) {
  const width = Math.max(LEAST, size);
  const height = width / SHAPE;
  const round = width * ROUND;
  const digits = Math.max(12, width * 0.36);
  return (
    <View aria-hidden testID="level-badge" style={{ width, height }}>
      <Art name={crestArt(level)} size={width} aspect={SHAPE} style={s.crest} />
      <View
        style={[
          s.round,
          { width: round, height: round, borderRadius: round / 2 },
          { top: height * MIDDLE - round / 2, start: (width - round) / 2 },
        ]}
      >
        <OnTone tone="paper">
          <AppText
            variant="label"
            maxFontSizeMultiplier={1}
            style={[
              s.number,
              { fontSize: digits, lineHeight: Math.round(digits * 1.4), marginHorizontal: -round },
            ]}
          >
            {String(level)}
          </AppText>
        </OnTone>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  crest: { position: "absolute", top: 0, start: 0 },
  round: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: c.page,
  },
  number: { color: c.ink, letterSpacing: -0.4 },
});
