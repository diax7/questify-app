import { useLocalSearchParams } from "expo-router";
import { AgendaPage } from "#src/places/AgendaPage.tsx";

/** The event's agenda. `session` opens one of its sessions, from the map or a link. */
export default function AgendaRoute() {
  const { session } = useLocalSearchParams<{ session?: string }>();
  return <AgendaPage asked={session} />;
}
