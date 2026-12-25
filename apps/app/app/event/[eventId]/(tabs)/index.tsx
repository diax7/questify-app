import { useEffect } from "react";
import { useEvent } from "#src/event/EventContext.tsx";
import type { Home } from "#src/event/home-api.ts";
import { LocationPrompt } from "#src/event/LocationEntry.tsx";
import { Outside, Suspended } from "#src/event/Outside.tsx";
import { useNoteReviewDemo } from "#src/event/review-demo-flag.ts";
import { TownHome } from "#src/event/TownHome.tsx";
import { useHome } from "#src/event/use-home.ts";
import { useJoinLocation } from "#src/event/use-join-location.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";

/** The event's name stays known for the bar of its other pages, and for the next time Home opens. */
function useNoteName(home: Home | undefined): void {
  const { language } = useI18n();
  const { rememberName } = useEvent();
  const name = home === undefined ? "" : textIn(home.event.name, language);
  useEffect(() => {
    if (name !== "") rememberName(name);
  }, [name, rememberName]);
}

/** The event's Home (FR-801 to FR-804): the town for a player who is in, else what they wait for. */
export default function EventHomeScreen() {
  const { eventId } = useEvent();
  const { state, ranking, again } = useHome(eventId);
  const home = state?.kind === "home" ? state.home : undefined;
  const location = useJoinLocation(home);
  useNoteReviewDemo(eventId, home);
  useNoteName(home);
  if (state?.kind === "unavailable") return <Suspended again={again} />;
  if (home !== undefined && home.standing.status !== "active")
    return <Outside home={home} again={again} />;
  return (
    <>
      <LocationPrompt visible={location.shown} onContinue={location.proceed} />
      <TownHome
        key={eventId}
        home={home}
        failed={state?.kind === "network"}
        ranking={ranking}
        again={again}
      />
    </>
  );
}
