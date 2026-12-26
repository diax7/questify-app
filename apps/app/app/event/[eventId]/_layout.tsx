import { Stack, useLocalSearchParams } from "expo-router";
import { EventProvider } from "#src/event/EventContext.tsx";
import { usePurseFromStart } from "#src/event/use-purse-from-start.ts";
import { Celebration } from "#src/preview/Celebration.tsx";

export { ScreenCrashed as ErrorBoundary } from "#src/gate/Crashed.tsx";

/** Inside one event: its tabs, with the ranking and the event's information as screens over them (T-113). */
export default function EventLayout() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  usePurseFromStart(eventId);
  return (
    <EventProvider eventId={eventId}>
      <Stack screenOptions={{ headerShown: false }} />
      <Celebration />
    </EventProvider>
  );
}
