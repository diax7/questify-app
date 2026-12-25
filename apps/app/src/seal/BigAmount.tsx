import { EXPEDITION as c, type CurrencyIcon } from "@questify/shared";
import type { Ref } from "react";
import { StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { CURRENCY_ART } from "#src/art/meaning.ts";
import { CountingNumber } from "#src/components/motion.tsx";
import { useTone } from "#src/components/Tone.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { plus } from "#src/seal/seal-words.ts";

/**
 * "+60" with the coin, as large as the moment. It stands still while coins take it to the purse, and counts up by itself
 * where there is no purse: give it 0 first then.
 */
export function BigAmount({
  points,
  coin,
  ref,
}: Readonly<{ points: number; coin: CurrencyIcon; ref?: Ref<View> }>) {
  const { language } = useI18n();
  const night = useTone() === "night";
  return (
    <View ref={ref} style={s.line}>
      <CountingNumber
        variant="display"
        style={{ ...s.points, color: night ? c.gleam : c.ink }}
        value={points}
        format={(shown) => plus(shown, language)}
      />
      <Art name={CURRENCY_ART[coin]} size={38} />
    </View>
  );
}

const s = StyleSheet.create({
  line: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 },
  points: { fontSize: 44, lineHeight: 54 },
});
