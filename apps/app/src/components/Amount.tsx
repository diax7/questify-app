import type { TextVariant, Theme } from "@questify/shared";
import { View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { CURRENCY_ART } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";
import { amountLabel, knownIcon } from "#src/event/amount.ts";
import { useCurrencyIcon, useTerms } from "#src/event/EventContext.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { useThemedStyles } from "#src/theme/theme.tsx";

/**
 * The event's currency (FR-405): the same picture beside a number and in the coins that fly. Decorative: the text beside
 * it, or its accessibility label, names the currency.
 */
export function CurrencyIcon({ size }: Readonly<{ size: number }>) {
  return <Art name={CURRENCY_ART[knownIcon(useCurrencyIcon())]} size={size} />;
}

/**
 * An amount in the event's currency (FR-404, FR-405): compact (the icon and the number) where space is short, such as
 * quest cards and ranking rows, or labelled (the icon, the word and the number). It is always read aloud with the word.
 */
export function Amount({
  amount,
  form,
  variant = "body",
  muted = false,
}: Readonly<{
  /** Already formatted: Western digits, a sign where it has one. */
  amount: string;
  form: "compact" | "labelled";
  variant?: TextVariant;
  muted?: boolean;
}>) {
  const { t, language } = useI18n();
  const terms = useTerms();
  const styles = useThemedStyles(makeStyles);
  const label = amountLabel(t, terms, language, amount);
  return (
    <View accessible accessibilityLabel={label} style={styles.row}>
      <CurrencyIcon size={20} />
      <AppText variant={variant} muted={muted}>
        {form === "compact" ? amount : label}
      </AppText>
    </View>
  );
}

const makeStyles = (theme: Theme) => ({
  row: { flexDirection: "row" as const, alignItems: "center" as const, gap: theme.spacing.xs },
});
