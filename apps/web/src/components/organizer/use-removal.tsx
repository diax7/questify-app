"use client";

import type { Language } from "@questify/shared";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useConfirmation } from "#src/components/useConfirmation.tsx";

/** Something that can be taken off a list of the event. */
export type Leaving = Readonly<{
  /** Its own name, so nobody takes off the wrong one. */
  name: string;
  /** The question, and what follows from a yes. */
  title: string;
  body: string;
  /** The word on the button. */
  action: string;
  /** Where it is deleted, after the event's own address. */
  path: string;
  /** What is said once it is gone. */
  says: string;
}>;

/** Takes something off a list: it asks first, and `done` hears what to say once it is gone. Draw `dialog` once in the page. */
export function useRemoval(language: Language, api: string, done: (says: string) => void) {
  const { send } = useChange(language, api);
  const { ask, dialog } = useConfirmation(language);
  const remove = ({ name, title, body, action, path, says }: Leaving) =>
    ask({
      title,
      body,
      facts: (
        <strong>
          <bdi>{name}</bdi>
        </strong>
      ),
      confirmLabel: action,
      tone: "danger",
      run: async () => {
        if ((await send({ method: "DELETE", path })) !== null) {
          done(says);
        }
      },
    });
  return { remove, dialog };
}
