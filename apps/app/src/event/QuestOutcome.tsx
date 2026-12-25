import { IDEA_ART } from "#src/art/meaning.ts";
import { Alarm } from "#src/components/Controls.tsx";
import { Note } from "#src/components/Note.tsx";
import { toldOf, type Refused } from "#src/event/outcome-text.ts";
import { useI18n } from "#src/i18n/provider.tsx";

/** Why an answer paid nothing. It stands directly under what was answered, which stays as it was typed or chosen. */
export function QuestOutcome({ answer }: Readonly<{ answer: Refused | null }>) {
  const { t, language } = useI18n();
  const told = answer === null ? null : toldOf(answer, t, language);
  if (told === null) return null;
  return told.calm ? (
    <Note art={IDEA_ART.time} text={told.text} alert />
  ) : (
    <Alarm text={told.text} />
  );
}
