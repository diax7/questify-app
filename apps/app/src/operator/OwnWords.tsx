import type { StyleProp, TextStyle } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { nameRuns } from "#src/event/full-name.ts";
import { Directed } from "#src/i18n/Directed.tsx";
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
  return (
    <Directed direction={runs}>
      <AppText selectable style={[style, { writingDirection: runs }]}>
        {written(text)}
      </AppText>
    </Directed>
  );
}
