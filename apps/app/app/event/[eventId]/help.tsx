import { useLocalSearchParams } from "expo-router";
import { Loaded } from "#src/components/Loaded.tsx";
import { EventPage } from "#src/event/EventScreen.tsx";
import { PhotosOn } from "#src/event/PhotoField.tsx";
import { RequestList } from "#src/event/Requests.tsx";
import { useHelp } from "#src/event/use-help.ts";
import { initialOf } from "#src/help/center.ts";
import { TicketCenter } from "#src/help/TicketCenter.tsx";
import { useEventName } from "#src/places/use-info.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { ListSkeleton } from "#src/motion/Skeleton.tsx";

type Opened = { card?: string; kind?: string; questId?: string; questTitle?: string };

/**
 * Get help inside an event (T-310, T-312): the ways to ask with this event fixed, and Your requests in every state. They
 * stand first while the event's team takes nothing new, and when an answer waits that nobody has read, unless the page
 * was opened to write something. App problem and Suggestion go to Questify and stay.
 */
export default function HelpScreen() {
  const { t } = useI18n();
  const initial = initialOf(useLocalSearchParams<Opened>());
  const { eventId, mine, home, pulled, answered, photos, off, refuse } = useHelp();
  const name = useEventName(home);
  const closed = off !== null && off !== undefined;
  const first = closed || (answered && initial === undefined);
  const requests = (
    <Loaded
      read={mine}
      size="section"
      outline={answered ? <ListSkeleton rows={1} tall={132} /> : <></>}
    >
      {(tickets) => <RequestList tickets={tickets} />}
    </Loaded>
  );
  return (
    <EventPage title={t("help.title")} scroll pull={pulled}>
      {first ? requests : null}
      <PhotosOn.Provider value={photos}>
        <TicketCenter
          event={{ id: eventId, sendingOff: off }}
          name={name}
          initial={initial}
          onSent={mine.retry}
          onOff={refuse}
        />
      </PhotosOn.Provider>
      {first ? null : requests}
    </EventPage>
  );
}
