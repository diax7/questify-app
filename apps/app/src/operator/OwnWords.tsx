import type { StyleProp, TextStyle } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { nameRuns } from "#src/event/full-name.ts";
import { Directed } from "#src/i18n/Directed.tsx";
import { beginning } from "#src/i18n/own-way.ts";
import { written } from "#src/operator/written.ts";

/**
 * What a person wrote, as they wrote it: from the side its first letter runs from, whatever the language of the page, so a
 * full stop stands at the end and a word from the other language is not taken for a line that begins somewhere else.
 */
export function OwnWords({
  text,
  style,
}: Readonly<{ text: string; style?: StyleProp<TextStyle> }>) {
  const runs = nameRuns(text);
  // The box has the side of the words, so inside it they begin there, not on the page's side.
  const browser = { dir: runs };
  return (
    <Directed direction={runs}>
      <AppText
        {...browser}
        selectable
        style={[beginning(runs === "rtl"), style, { writingDirection: runs }]}
      >
        {written(text)}
      </AppText>
    </Directed>
  );
}
