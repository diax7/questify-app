import type { ReactNode } from "react";
import { EventProvider } from "#src/event/EventContext.tsx";
import { SealPicture } from "#src/seal/SealPicture.tsx";
import { SealStage } from "#src/seal/SealStage.tsx";
import { useQuestWatch } from "#src/seal/use-quest-watch.ts";
import { useWaysToTrail } from "#src/seal/use-ways-to-trail.ts";

type Watched = Readonly<{ eventId: string; questId: string; children: ReactNode }>;

function Watching({ eventId, questId, children }: Watched) {
  const { taken, picture, type } = useQuestWatch(eventId, questId);
  const out = useWaysToTrail(eventId, taken !== null);
  return (
    <>
      <SealPicture {...picture} />
      {taken === null ? children : null}
      {/* It waits beside the page from the start, so the event's own words and coin are there when the seal falls. */}
      <EventProvider eventId={eventId}>
        {taken === null ? null : (
          <SealStage eventId={eventId} taken={taken} type={type} out={out} />
        )}
      </EventProvider>
    </>
  );
}

/**
 * Around a page a player holds out to the event's team, such as My QR (FR-306, PE-17): the moment a scan finishes the
 * quest they came from, its seal takes the place of the page. Without a quest it is the page and nothing more.
 */
export function QuestWatch({
  eventId,
  questId,
  children,
}: Readonly<{ eventId?: string | undefined; questId?: string | undefined; children: ReactNode }>) {
  if (eventId === undefined || questId === undefined) return <>{children}</>;
  return (
    <Watching key={questId} eventId={eventId} questId={questId}>
      {children}
    </Watching>
  );
}
