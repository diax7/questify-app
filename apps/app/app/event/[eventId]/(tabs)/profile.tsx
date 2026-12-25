import { useEvent } from "#src/event/EventContext.tsx";
import { ProfileScreen } from "#src/screens/ProfileScreen.tsx";

/** The same profile as outside, as one of the event's tabs. */
export default function EventProfileScreen() {
  const { eventId } = useEvent();
  return <ProfileScreen eventId={eventId} />;
}
