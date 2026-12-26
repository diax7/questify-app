import { router } from "expo-router";
import { useEffect, type ReactNode } from "react";
import { keyValueStore } from "#src/api/app-session.ts";
import { usePull } from "#src/api/use-fresh.ts";
import { IDEA_ART } from "#src/art/meaning.ts";
import { Failed, StateView } from "#src/components/StateView.tsx";
import { useEvent } from "#src/event/EventContext.tsx";
import { EventScreen } from "#src/event/EventScreen.tsx";
import { nextStop } from "#src/event/next-stop.ts";
import { QuestSheet } from "#src/event/QuestSheet.tsx";
import type { CompletionAnswer, QuestsView } from "#src/event/quests-api.ts";
import { useSponsors } from "#src/event/useSponsors.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { useQuestifySync } from "#src/questify/QuestifySyncProvider.tsx";
import { Lit } from "#src/trail/Lit.tsx";
import { TrailAhead } from "#src/trail/TrailAhead.tsx";
import { columnOf } from "#src/trail/TrailList.tsx";
import { Night, TrailPage } from "#src/trail/TrailPage.tsx";
import { recallTrail, useTrailMemory } from "#src/trail/trail-memory.ts";
import { useOpenQuest } from "#src/trail/use-open-quest.ts";
import { useQuests, type Quests } from "#src/trail/use-quests.ts";
import { useWayOn } from "#src/trail/use-way-on.ts";

/** A member the event's team has not let in yet. */
function Waiting() {
  const { t } = useI18n();
  const { eventId } = useEvent();
  const about = {
    label: t("town.aboutEvent"),
    onPress: () => router.push(`/event/${eventId}/info`),
  };
  return <StateView pose="wait" title={t("eventHome.waitingTitle")} action={about} />;
}

/** An event whose team has not added a quest yet. */
function NoQuests() {
  const { t } = useI18n();
  return <StateView pose="wait" title={t("town.moreSoon")} action={useWayOn("between")} />;
}

const hasQuests = (view: QuestsView): boolean =>
  view.categories.some((stage) => stage.quests.length > 0);

/** What stands where the trail would be, or null while the trail is on its way. */
function insteadOf({ said, view, again }: Quests): ReactNode {
  if (view !== null) return hasQuests(view) ? null : <NoQuests />;
  if (said === "network") return <Failed onRetry={again} />;
  return said === "pending" ? <Waiting /> : null;
}

/** The tab while it has no trail to show. */
function Without(quests: Quests) {
  const { t } = useI18n();
  const pull = usePull(quests.again);
  const instead = insteadOf(quests);
  if (instead !== null)
    return (
      <EventScreen title={t("nav.quests")} scroll pull={pull}>
        {instead}
      </EventScreen>
    );
  return (
    <EventScreen title={t("nav.quests")} flush>
      <Night count={<Lit done={0} total={0} />}>
        {(size) => <TrailAhead {...size} column={columnOf(size.width)} />}
      </Night>
    </EventScreen>
  );
}

/** The event's quests (FR-221, FR-222, FR-230, FR-1742; T-114) as a trail of lanterns, with each quest's page. */
export default function QuestsScreen() {
  const { t } = useI18n();
  const { tell } = useQuestifySync();
  const { eventId } = useEvent();
  const quests = useQuests(eventId);
  const { view, read, again } = quests;
  // Asked for with the quests and not after them: a sponsor's banner makes a sign of the road higher.
  const sponsors = useSponsors();
  const page = useOpenQuest(view);
  const memory = useTrailMemory(eventId);
  useEffect(() => {
    void recallTrail(keyValueStore, eventId);
  }, [eventId]);
  // What is paid or sent there is in the list this phone holds already.
  const refused = ({ kind }: CompletionAnswer) => {
    // The quest is gone, and its page with it: the app's news says so in its place.
    if (kind === "reload") {
      page.close();
      tell({ text: t("questsTab.notOpen.hidden"), art: IDEA_ART.hidden });
    }
    void read();
  };
  if (view === null || memory === null || !hasQuests(view)) return <Without {...quests} />;
  return (
    <>
      <TrailPage
        view={view}
        memory={memory}
        opened={page.last}
        sponsors={sponsors}
        again={again}
        onOpen={page.show}
      />
      <QuestSheet
        key={page.turn}
        quest={page.quest}
        timeZone={view.event.timezone}
        onClose={page.close}
        onCompleted={refused}
        next={nextStop(view)}
        onNext={page.goOn}
      />
    </>
  );
}
