import { useSyncExternalStore } from "react";
import { api } from "#src/api/app-session.ts";
import { createAnswers, type Unsent } from "#src/event/answers.ts";
import { sentPaid } from "#src/event/award.ts";
import { questPhotoPath, uploadDraft } from "#src/event/photos.ts";
import { sendSubmission } from "#src/event/submissions.ts";
import { follow } from "#src/seal/follow.ts";

/** This phone's texts and photos for quests, one place for the whole app: they are sent wherever the player is. */
export const answers = createAnswers({
  upload: (questId, draft) => uploadDraft(api.session, questPhotoPath(questId), draft),
  send: ({ questId, text, photoId, onScreen }, key) =>
    sendSubmission(api.session, questId, text, key, photoId, onScreen),
  // Somebody who has gone on is not called back to a seal: the trail knows, and so does the purse.
  alone: ({ eventId, quest }, answer) => {
    follow(
      api.session,
      eventId,
      { questId: quest.id, quest, answer: sentPaid(answer) },
      () => undefined,
    );
  },
});

/** An answer in this event that did not get through while its quest was not on the screen. */
export function useUnsent(eventId: string): Unsent | undefined {
  const unsent = useSyncExternalStore(answers.subscribe, answers.unsent, answers.unsent);
  return unsent.find((one) => one.eventId === eventId);
}
