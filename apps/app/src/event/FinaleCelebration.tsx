import { router } from "expo-router";
import { useEffect, useState } from "react";
import { api } from "#src/api/app-session.ts";
import { Sheet } from "#src/components/Sheet.tsx";
import type { Home } from "#src/event/home-api.ts";
import { fetchRecap } from "#src/event/recap-api.ts";
import { useFinale } from "#src/event/use-finale.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { Winners } from "#src/story/Winners.tsx";

/**
 * How many lanterns the player lit, as their story of the event counts them, so the two never differ. Null until that is
 * known; without an answer it is none, and the player is thanked.
 */
function useLit(eventId: string, asked: boolean): number | null {
  const [lit, setLit] = useState<number | null>(null);
  useEffect(() => {
    if (!asked) return undefined;
    let current = true;
    setLit(null);
    void fetchRecap(api.session, eventId)
      .catch(() => null)
      .then((answer) => {
        if (current) setLit(answer?.kind === "recap" ? answer.recap.questsDone : 0);
      });
    return () => {
      current = false;
    };
  }, [eventId, asked]);
  return lit;
}

/**
 * The winners are known (T-307b, FR-407): it has the whole screen, once per event on this phone, the first time Home reads
 * it (`useFinale`). It says what the player reached, and names nobody; the ranking does.
 */
export function FinaleCelebration({
  eventId,
  home: { event, finale, rankingOn },
}: Readonly<{ eventId: string; home: Pick<Home, "event" | "finale" | "rankingOn"> }>) {
  const { language } = useI18n();
  const { open, close } = useFinale(eventId, finale);
  const lit = useLit(eventId, open);
  const name = textIn(event.name, language);
  const see = () => {
    close();
    router.push({ pathname: "/event/[eventId]/ranking", params: { eventId } });
  };
  return (
    <Sheet bare visible={open} title={name} onClose={close} tone="night">
      <Winners
        place={finale?.place ?? null}
        lit={lit}
        name={name}
        onRanking={rankingOn ? see : null}
        onClose={close}
      />
    </Sheet>
  );
}
