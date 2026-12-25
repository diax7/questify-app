import { Stack } from "expo-router";

export { ScreenCrashed as ErrorBoundary } from "#src/gate/Crashed.tsx";

/** The events a person works at, each a route of its own, for the reason that `app/event/_layout.tsx` gives. */
export default function OperatorsLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
