import { termFor } from "@questify/shared";
import { StyleSheet, View } from "react-native";
import { COIN, COIN_GAP, type NextLook } from "#src/climb/next-place.ts";
import { AppText } from "#src/components/AppText.tsx";
import { CurrencyIcon } from "#src/components/Amount.tsx";
import { useTerms } from "#src/event/EventContext.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { Enter } from "#src/motion/Enter.tsx";

/** Under the player's own name: what is still missing to the next place, once they stand on their step. */
export function ToNext({
  words,
  look: { size, line, coin },
  there,
}: Readonly<{ words: string; look: NextLook; there: boolean }>) {
  const { language } = useI18n();
  const { currency } = useTerms();
  return (
    <Enter when={there} rise={5} style={[s.line, { gap: size * COIN_GAP }]}>
      {coin ? (
        <View role="img" aria-label={termFor(currency, language)}>
          <CurrencyIcon size={Math.round(size * COIN)} />
        </View>
      ) : null}
      <AppText
        variant="label"
        numberOfLines={1}
        testID="to-next"
        style={[s.words, { fontSize: size, lineHeight: line }]}
      >
        {words}
      </AppText>
    </Enter>
  );
}

const s = StyleSheet.create({
  line: { flexDirection: "row", alignItems: "center" },
  words: { fontVariant: ["tabular-nums"] },
});
