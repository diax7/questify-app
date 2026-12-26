import { StateView } from "#src/components/StateView.tsx";
import { overWords, type RoundOver } from "#src/event/game-words.ts";
import { useI18n } from "#src/i18n/provider.tsx";

/** What the last try of a game came to, in the place of a seal: nobody won it, and there is no other try. */
export function LastTry({ end }: Readonly<{ end: RoundOver }>) {
  const { t, language } = useI18n();
  const { title, line } = overWords(t, end, language);
  const none = t("play.game.noAttempts");
  return (
    <StateView
      pose="coffee"
      title={title}
      fact={line === undefined ? none : `${line}\n${none}`}
      alert
    />
  );
}
