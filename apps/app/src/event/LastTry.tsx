import { StateView } from "#src/components/StateView.tsx";
import { overLine, type RoundOver } from "#src/event/game-words.ts";
import { useI18n } from "#src/i18n/provider.tsx";

/** What the last try of a game came to, in the place of a seal: nobody won it, and there is no other try. */
export function LastTry({ end }: Readonly<{ end: RoundOver }>) {
  const { t, language } = useI18n();
  return (
    <StateView
      pose="coffee"
      title={overLine(t, end, language)}
      fact={t("play.game.noAttempts")}
      alert
    />
  );
}
