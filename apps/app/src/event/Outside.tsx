import { homeBlocks } from "@questify/shared";
import { router } from "expo-router";
import { usePull } from "#src/api/use-fresh.ts";
import { IDEA_ART } from "#src/art/meaning.ts";
import { Rows } from "#src/components/Row.tsx";
import { StateView } from "#src/components/StateView.tsx";
import { useEvent } from "#src/event/EventContext.tsx";
import { EventScreen } from "#src/event/EventScreen.tsx";
import type { Home } from "#src/event/home-api.ts";
import { WaitingList } from "#src/event/HomeList.tsx";
import { AnsweredRow } from "#src/event/WaitingForYou.tsx";
import { openWay } from "#src/event/ways.ts";
import { useI18n } from "#src/i18n/provider.tsx";

type Again = Readonly<{ again: () => Promise<void> }>;

/** The way back to the player's other events, for an event with nothing to do in it. */
function useBack() {
  const { t } = useI18n();
  return { label: t("eventHome.backHome"), onPress: () => router.replace("/home") };
}

/** An event Questify closed for a while (T-701): it may open again, so it stays the player's, and a pull asks once more. */
export function Suspended({ again }: Again) {
  const { t } = useI18n();
  return (
    <EventScreen scroll pull={usePull(again)}>
      <StateView art={IDEA_ART.shut} title={t("town.shut")} action={useBack()} />
    </EventScreen>
  );
}

/**
 * Home for a person who is not in yet (FR-1819, FR-1821): what they wait for with what the organizer wrote, or that they
 * were declined, and the one way on.
 */
export function Outside({ home, again }: Again & Readonly<{ home: Home }>) {
  const { t } = useI18n();
  const { featureOn, layout } = useEvent();
  const pull = usePull(again);
  const back = useBack();
  const { standing } = home;
  // They may ask the event team as well, and the answer waits here for them.
  const answered =
    home.helpUnread > 0 ? (
      <Rows>
        <AnsweredRow eventId={home.event.id} />
      </Rows>
    ) : null;
  if (standing.status !== "pending")
    return (
      <EventScreen scroll pull={pull}>
        <StateView pose="offline" title={t("eventHome.declined")} action={back} />
        {answered}
      </EventScreen>
    );
  return (
    <EventScreen scroll pull={pull}>
      <StateView
        pose="wait"
        title={t(standing.waitlisted ? "eventHome.waitlistTitle" : "eventHome.waitingTitle")}
        action={{ label: t("town.aboutEvent"), onPress: () => openWay("info", home.event.id) }}
      />
      {answered}
      <WaitingList home={home} shown={homeBlocks(featureOn, layout.home)} />
    </EventScreen>
  );
}
