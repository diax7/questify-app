import { EXPEDITION as c, type TextVariant, type Theme } from "@questify/shared";
import { Text, type TextProps } from "react-native";
import { useTextRoom } from "#src/components/TextRoom.tsx";
import { useTone, type Tone } from "#src/components/Tone.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { useTheme } from "#src/theme/theme.tsx";

type Props = TextProps & { variant?: TextVariant; muted?: boolean };

/** Ink on paper, cream at night. */
function inkFor(tone: Tone, muted: boolean, { text, textMuted }: Theme["colors"]): string {
  if (tone === "night") return muted ? c.sand : c.cream;
  return muted ? textMuted : text;
}

/**
 * All text goes through this, so type and colour come from the theme and from what lies under the words (`Tone.tsx`), and
 * never from a screen. No `textAlign` is set: text starts at the start of its container's direction, which the root of the
 * app sets from the language. React Native treats "left" and "right" relative to that direction, so a fixed side here would
 * be flipped twice in Arabic.
 */
export function AppText({ variant = "body", muted = false, style, ...rest }: Props) {
  const { rtl } = useI18n();
  const { theme, text } = useTheme();
  const tone = useTone();
  const most = useTextRoom();
  return (
    <Text
      // Allow accessible text enlargement without forcing a fixed device scale.
      maxFontSizeMultiplier={most}
      {...rest}
      style={[
        text[variant],
        {
          color: inkFor(tone, muted, theme.colors),
          writingDirection: rtl ? "rtl" : "ltr",
        },
        style,
      ]}
    />
  );
}
