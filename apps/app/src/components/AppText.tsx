import { EXPEDITION as c, type TextVariant, type Theme } from "@questify/shared";
import { Platform, Text, useWindowDimensions, type TextProps } from "react-native";
import { wordsHeldTogether } from "#src/components/joined-letters.ts";
import { wordsAt } from "#src/components/larger-words.ts";
import { useTextRoom } from "#src/components/TextRoom.tsx";
import { useTone, type Tone } from "#src/components/Tone.tsx";
import { otherLanguageOf, runsAs, spokenAs } from "#src/i18n/own-way.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { useTheme } from "#src/theme/theme.tsx";

type Props = TextProps & {
  variant?: TextVariant;
  muted?: boolean;
  /** All of it is what somebody wrote at length: a description, an answer, a message (`own-way.ts`). */
  own?: boolean;
};

/** In a browser a heading has a level: the large title of a page is its first, everything else that heads a part is under it. */
const levelOf = (role: Props["accessibilityRole"], variant: TextVariant) =>
  role === "header" && variant !== "display" ? { "aria-level": 2 } : null;

/** The phone's own letter size, where the app has to draw larger letters itself (`larger-words.ts`); 1 anywhere else. */
const useLetters = Platform.OS === "android" ? () => useWindowDimensions().fontScale : () => 1;

/** A text that Android may cut keeps its three dots in Arabic (`joined-letters.ts`). */
const wordsOf = ({ children, numberOfLines }: TextProps) =>
  Platform.OS === "android" ? wordsHeldTogether(children, numberOfLines) : children;

/** Ink on paper, cream at night. */
function inkFor(tone: Tone, muted: boolean, { text, textMuted }: Theme["colors"]): string {
  if (tone === "night") return muted ? c.sand : c.cream;
  return muted ? textMuted : text;
}

/**
 * All text goes through this, so type and colour come from the theme and from what lies under the words (`Tone.tsx`), and
 * never from a screen. No `textAlign` is set: text starts at the start of its container's direction, which the root of the
 * app sets from the language. React Native treats "left" and "right" relative to that direction, so a fixed side here would
 * be flipped twice in Arabic. Words in the other language than the page's run their own way, and are said so.
 */
export function AppText({ variant = "body", muted = false, own = false, style, ...rest }: Props) {
  const { rtl, language } = useI18n();
  const { theme, text } = useTheme();
  const tone = useTone();
  const most = useTextRoom();
  const other = otherLanguageOf(rest.children, language, own);
  const letters = useLetters();
  const drawn = [
    text[variant],
    {
      color: inkFor(tone, muted, theme.colors),
      writingDirection: rtl ? ("rtl" as const) : ("ltr" as const),
    },
    other && runsAs(other, language),
    style,
  ];
  // Allow accessible text enlargement without forcing a fixed device scale.
  const props = {
    maxFontSizeMultiplier: most,
    ...levelOf(rest.accessibilityRole, variant),
    ...rest,
  };
  return (
    <Text
      {...(other && spokenAs(other, language))}
      {...props}
      {...wordsAt(letters, props.maxFontSizeMultiplier, drawn)}
    >
      {wordsOf(rest)}
    </Text>
  );
}
