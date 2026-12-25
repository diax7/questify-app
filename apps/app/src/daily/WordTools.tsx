import { EXPEDITION as c, type DailyLanguage } from "@questify/shared";
import { useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { IDEA_ART } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";
import { RoundButton } from "#src/components/RoundButton.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { Segmented } from "#src/components/Segmented.tsx";
import { Sheet } from "#src/components/Sheet.tsx";
import { OnTone } from "#src/components/Tone.tsx";
import type { Mark } from "#src/daily/daily-state.ts";
import { LetterTile } from "#src/daily/LetterTile.tsx";
import { SIGNS } from "#src/daily/tiles.ts";
import { useI18n } from "#src/i18n/provider.tsx";

/** Each language is named in itself, as short as a key. */
const NAMES: Readonly<Record<DailyLanguage, string>> = { ar: "عربي", en: "EN" };

/** Which of the two words to play. The first guess settles it, and the switch goes. */
export function WordLanguage({
  languages,
  chosen,
  onPick,
}: Readonly<{
  languages: readonly DailyLanguage[];
  chosen: DailyLanguage;
  onPick: (language: DailyLanguage) => void;
}>) {
  const { t } = useI18n();
  return (
    <View style={s.switch}>
      <Segmented
        label={t("daily.word.language")}
        choices={languages.map((id) => ({ id, label: NAMES[id] }))}
        chosen={chosen}
        onChoose={onPick}
      />
    </View>
  );
}

/** A letter to show each mark on. */
const SAMPLES: Readonly<Record<DailyLanguage, Readonly<Record<Mark, string>>>> = {
  ar: { 2: "ن", 1: "و", 0: "ر" },
  en: { 2: "s", 1: "u", 0: "n" },
};

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** What the three faces of a letter mean, for whoever asks once they have seen them (ADR-370). */
export function WordMarks({
  title,
  language,
}: Readonly<{ title: string; language: DailyLanguage }>) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <>
      <RoundButton
        icon="information-outline"
        label={`${t("common.info")}: ${title}`}
        onPress={() => setOpen(true)}
      />
      <OnTone tone="paper">
        <Sheet visible={open} title={title} onClose={() => setOpen(false)}>
          <Rows>
            {([2, 1, 0] as const).map((mark) => (
              <Row
                key={mark}
                lead={
                  <LetterTile
                    letter={SAMPLES[language][mark]}
                    language={language}
                    look={mark}
                    size={44}
                  />
                }
                title={capital(t(SIGNS[mark].label))}
              />
            ))}
          </Rows>
        </Sheet>
      </OnTone>
    </>
  );
}

/** Why a word was not taken, right at its row, until the next key. `paused`: no word is taken now, whatever it is. */
export function WordNotice({ text, paused }: Readonly<{ text: string; paused: boolean }>) {
  return (
    <View accessibilityRole="alert" style={s.notice}>
      {paused ? <Art name={IDEA_ART.time} size={24} /> : null}
      <AppText variant="label" style={s.words}>
        {text}
      </AppText>
    </View>
  );
}

/** In a browser a screen reader reads what appears in a box like this; a phone is told instead (`useAloud`). */
export function WordHeard({ words }: Readonly<{ words: string | null }>) {
  if (Platform.OS !== "web") return null;
  return (
    <View accessibilityLiveRegion="polite" pointerEvents="none" style={s.heard}>
      <AppText>{words}</AppText>
    </View>
  );
}

const s = StyleSheet.create({
  heard: { position: "absolute", width: 1, height: 1, overflow: "hidden", opacity: 0 },
  // As wide as the title of the smallest phone allows, which then stays on one line.
  switch: { width: 96 },
  notice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: c.edge,
    backgroundColor: c.ivory,
    boxShadow: "0 6px 16px #0F080399",
  },
  words: { flexShrink: 1, fontSize: 14, lineHeight: 21, textAlign: "center", color: c.ink },
});
