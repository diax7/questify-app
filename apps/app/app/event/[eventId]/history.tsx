import { useEvent } from "#src/event/EventContext.tsx";
import { History } from "#src/souk/History.tsx";

export default function HistoryScreen() {
  const { eventId } = useEvent();
  return <History key={eventId} eventId={eventId} />;
}
