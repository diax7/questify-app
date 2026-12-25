"use client";

import { useState } from "react";
import { useChecked } from "#src/components/organizer/use-checked.ts";

/**
 * A form as it is typed: what it opened with, what is wrong with it now, and when that may be said. `wrongIn` names every
 * field that cannot be sent as it is; `refuse` marks the one the server refused, in the server's words where the page has
 * none, until something is typed again.
 */
export function useTyped<Typed extends object, Name extends string>(
  first: () => Typed,
  wrongIn: (typed: Typed) => readonly Name[],
) {
  const [start] = useState(first);
  const [typed, setTyped] = useState(start);
  const [refused, setRefused] = useState<Readonly<{ field: Name; says: string }> | null>(null);
  const checked = useChecked<Name>();
  const wrong = wrongIn(typed);
  return {
    typed,
    dirty: JSON.stringify(typed) !== JSON.stringify(start),
    right: wrong.length === 0,
    set: (change: Partial<Typed>) => {
      setTyped((now) => ({ ...now, ...change }));
      setRefused(null);
    },
    /** Whether the page says now that this field is wrong. `empty`: nothing stands in it. */
    shows: (field: Name, empty = false): boolean =>
      wrong.includes(field) && checked.says(field, empty),
    /** What the server said about this field. */
    refusal: (field: Name): string | undefined =>
      refused?.field === field ? refused.says : undefined,
    refuse: (field: Name, says: string) => setRefused({ field, says }),
    /** For a field's `onBlur`. */
    leave: checked.leave,
    /** The form was sent: from now on every field says what is wrong with it. */
    send: checked.send,
  };
}
