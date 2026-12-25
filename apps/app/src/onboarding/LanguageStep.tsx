import { EXPEDITION as c, type Language } from "@questify/shared";
import { Animated, StyleSheet } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { Button } from "#src/components/Controls.tsx";
import { LANGUAGE_OPTIONS } from "#src/i18n/language.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { Enter } from "#src/motion/Enter.tsx";
import { beat, nativeDriver } from "#src/motion/timing.ts";
import { useAfter } from "#src/motion/use-after.ts";
import { usePresence } from "#src/motion/use-presence.ts";
import { FIRST_LANTERN } from "#src/onboarding/story-stage.ts";

/** Questify's name under the lantern that has stood there since the splash screen. It goes when the night falls. */
export function Greeting({ shown }: Readonly<{ shown: boolean }>) {
  const { t } = useI18n();
  const { drawn, value } = usePresence(shown, { native: nativeDriver });
  if (!drawn) return null;
  return (
    <Animated.View pointerEvents="none" style={[s.place, { opacity: value }]}>
      <AppText
        accessibilityRole="header"
        accessibilityLabel={`${c.name}. ${t("onboarding.language.title")}`}
        variant="display"
        maxFontSizeMultiplier={1.3}
        style={s.name}
      >
        {c.name}
      </AppText>
    </Animated.View>
  );
}

/** Each language in its own words, the phone's own first and filled in. One tap chooses and goes on. */
export function LanguageButtons({
  shown,
  chosen,
  onChoose,
}: Readonly<{
  shown: boolean;
  chosen: Language | undefined;
  onChoose: (language: Language) => void;
}>) {
  const { language } = useI18n();
  const { drawn, value } = usePresence(shown, { native: nativeDriver });
  const there = useAfter(true, beat.arrive);
  const own = LANGUAGE_OPTIONS.filter(({ code }) => code === language);
  const other = LANGUAGE_OPTIONS.filter(({ code }) => code !== language);
  if (!drawn) return null;
  return (
    <Animated.View pointerEvents={shown ? "auto" : "none"} style={[s.row, { opacity: value }]}>
      {[...own, ...other].map(({ code, name }, index) => (
        <Enter key={code} when={there} index={2 + index * 2} style={s.half}>
          <Button
            tall={64}
            kind={index === 0 ? "primary" : "quiet"}
            label={name}
            busy={chosen === code}
            disabled={chosen !== undefined && chosen !== code}
            onPress={() => onChoose(code)}
          />
        </Enter>
      ))}
    </Animated.View>
  );
}

const s = StyleSheet.create({
  // The lantern stands in the middle of the window; its foot is a little over a third of its picture below that.
  place: { position: "absolute", top: "50%", start: 0, end: 0, alignItems: "center" },
  name: { marginTop: FIRST_LANTERN * 0.44, fontSize: 40, lineHeight: 54, letterSpacing: -0.6 },
  row: { flexDirection: "row", gap: 12 },
  half: { flex: 1 },
});
