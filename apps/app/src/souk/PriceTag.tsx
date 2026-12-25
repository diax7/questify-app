import { EXPEDITION as c, formatNumber } from "@questify/shared";
import { StyleSheet, View } from "react-native";
import { CurrencyIcon } from "#src/components/Amount.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { amountText } from "#src/event/amount.ts";
import { useTerms } from "#src/event/EventContext.tsx";
import { useI18n } from "#src/i18n/provider.tsx";

/**
 * What a prize costs, hanging on it. It shines once the player can pay it: the one light on the shelves. The coin says the
 * currency to the eye, the label to the ear.
 */
export function PriceTag({ price, glows }: Readonly<{ price: number; glows: boolean }>) {
  const { t, language } = useI18n();
  const terms = useTerms();
  return (
    <View style={[s.tag, glows && s.glows]}>
      <CurrencyIcon size={20} />
      <AppText
        variant="label"
        accessibilityLabel={amountText(t, terms, language, price)}
        maxFontSizeMultiplier={1.5}
        style={[s.price, glows && s.bright]}
      >
        {formatNumber(price, language)}
      </AppText>
    </View>
  );
}

const s = StyleSheet.create({
  tag: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 5,
    minHeight: 30,
    paddingStart: 5,
    paddingEnd: 11,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: "#FFF9EF24",
    backgroundColor: "#24160CD9",
  },
  glows: {
    borderColor: c.gold,
    backgroundColor: c.pine,
    boxShadow: "0 0 14px #F6C25B8C, 0 0 3px #FFE7AE99",
  },
  price: { color: c.sand, fontSize: 16, lineHeight: 23, fontVariant: ["tabular-nums"] },
  bright: { color: c.cream },
});
