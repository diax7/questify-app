import { useContext, useEffect, useRef, useSyncExternalStore } from "react";
import type { OpenAnswer } from "#src/event/answers.ts";
import { sentPaid } from "#src/event/award.ts";
import type { EntryProps } from "#src/event/entry.ts";
import { useEvent } from "#src/event/EventContext.tsx";
import { answers } from "#src/event/my-answers.ts";
import { choosePhoto, useLostPhoto, type PhotoFieldState } from "#src/event/PhotoField.tsx";
import { SendingContext } from "#src/event/sending.ts";
import type { SendAnswer } from "#src/event/submissions.ts";

/** Holds the page while the answer itself is on its way, which takes a moment. A photo takes its time: nobody waits for it. */
function useHeld(sends: OpenAnswer["sends"]): void {
  const { tell } = useContext(SendingContext);
  const holds = sends === "answer";
  useEffect(() => {
    if (!holds) return undefined;
    tell(true);
    return () => tell(false);
  }, [holds, tell]);
}

/** The text and the photo a player answers this quest with, as they stand on its page, and how they are sent. */
export function useAnswer(
  { quest, onPaid, onRefused }: Pick<EntryProps, "quest" | "onPaid" | "onRefused">,
  wall: boolean,
) {
  const { id } = quest;
  const { eventId } = useEvent();
  const { settling } = useContext(SendingContext);
  const read = () => answers.of(id);
  const answer = useSyncExternalStore(answers.subscribe, read, read);
  const { text, draft, onScreen, note, sends, refused } = answer;
  const hears = useRef<(end: SendAnswer) => void>(() => undefined);
  hears.current = (end) => {
    if (end.kind === "sent") onPaid(sentPaid(end));
    else if (end.kind !== "guidelines") onRefused(end);
  };
  useEffect(() => answers.watch(id, (end) => hears.current(end)), [id]);
  useHeld(sends);
  /** The last refusal was about what stood there before. */
  const change = (part: Partial<Pick<OpenAnswer, "text" | "draft" | "onScreen" | "note">>) =>
    answers.change(id, { ...part, refused: null });
  useLostPhoto(id, (found) => {
    if (answers.of(id).draft === null) change({ draft: found });
  });
  const photos: PhotoFieldState = {
    photo: draft === null ? null : draft.photo,
    note,
    uploading: sends === "photo",
    pick: async (source) => {
      const chosen = await choosePhoto(source, id);
      change(chosen.draft === null ? { note: chosen.note } : chosen);
    },
    clear: () => change({ draft: null }),
  };
  return {
    text,
    setText: (written: string) => change({ text: written }),
    photos,
    onScreen,
    setOnScreen: (on: boolean) => change({ onScreen: on }),
    /** The guidelines changed: the server wants the new ones accepted before it takes an answer. */
    rules: refused?.kind === "guidelines",
    refused: refused?.kind === "guidelines" ? null : refused,
    waits: sends !== null || settling,
    submit: () => void answers.submit({ eventId, quest, wall }),
  };
}
