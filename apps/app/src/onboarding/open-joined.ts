import { router } from "expo-router";
import { keyValueStore } from "#src/api/app-session.ts";
import { eventRoute, storyRoute } from "#src/onboarding/intro-flow.ts";
import { introDue, readIntroState, writeIntroState } from "#src/onboarding/intro-state.ts";

/** Whether the story is still to come on this phone (FR-1802). */
export const storyDue = async (): Promise<boolean> => introDue(await readIntroState(keyValueStore));

/** The story after a join (FR-1801). Each of its cards leads into the event, and the first one notes that it was seen. */
export const followWithStory = (eventId: string): void => router.replace(storyRoute(eventId));

/** "Go to the event": straight into it. Who went past the story does not meet it later; Profile can still replay it. */
export async function goIn(eventId: string): Promise<void> {
  await writeIntroState(keyValueStore, "seen");
  router.replace(eventRoute(eventId));
}
