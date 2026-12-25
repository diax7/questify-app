"use client";

import { useState } from "react";
import { startName, type Basics, type Source } from "#src/lib/new-event.ts";

/** The fields of one start, as they were typed so far. */
export type Typed = Readonly<{
  typed: Basics | undefined;
  type: (edit: (before: Basics | undefined) => Basics) => void;
}>;

/**
 * What was typed into a new event, kept apart for each start. It outlives the steps: whoever goes back to look at another
 * start, and chooses this one again, finds it as it was.
 */
export function useTyped(): (source: Source) => Typed {
  const [kept, setKept] = useState<Readonly<Record<string, Basics>>>({});
  return (source) => {
    const start = startName(source);
    return {
      typed: kept[start],
      type: (edit) => setKept((before) => ({ ...before, [start]: edit(before[start]) })),
    };
  };
}
