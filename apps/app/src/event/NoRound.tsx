import { Note } from "#src/components/Note.tsx";
import { isNotNow, notNowOf, type NoRound as Why } from "#src/event/game-words.ts";
import { QuestOutcome } from "#src/event/QuestOutcome.tsx";
import { useClock } from "#src/event/use-clock.ts";
import { useI18n } from "#src/i18n/provider.tsx";

/** Why a game cannot be played now: a reason of its own with its picture, or one that any quest can have. */
export function NoRound({ why, alert = false }: Readonly<{ why: Why; alert?: boolean }>) {
  const { t, language } = useI18n();
  const now = useClock();
  return isNotNow(why) ? (
    <Note {...notNowOf(t, why, language, now)} alert={alert} />
  ) : (
    <QuestOutcome answer={why} />
  );
}
