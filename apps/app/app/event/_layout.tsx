import { Stack } from "expo-router";

export { ScreenCrashed as ErrorBoundary } from "#src/gate/Crashed.tsx";

/**
 * The events of a player. This frame makes the route of one event `[eventId]`: the router looks for a changed address only
 * in a name that is nothing else, and in `event/[eventId]` a switch or a tapped notification would keep the old event open.
 */
export default function EventsLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
