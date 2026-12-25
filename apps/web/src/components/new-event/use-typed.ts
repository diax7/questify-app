"use client";

import { useState } from "react";
import { isTyped, startName, type Basics, type Source } from "#src/lib/new-event.ts";

/** The fields of one start, as they were typed so far, over what they opened with. */
export type Typed = Readonly<{
  typed: Basics | undefined;
  type: (first: Basics, patch: Partial<Basics>) => void;
}>;

type Kept = Readonly<Record<string, Readonly<{ first: Basics; basics: Basics }>>>;

/**
 * What was typed into a new event, kept apart for each start. It outlives the steps: whoever goes back to look at another
 * start, and chooses this one again, finds it as it was. `unsaved` says whether any of them holds something.
 */
export function useTyped(): Readonly<{ typedFor: (source: Source) => Typed; unsaved: boolean }> {
  const [kept, setKept] = useState<Kept>({});
  const typedFor = (source: Source): Typed => {
    const start = startName(source);
    return {
      typed: kept[start]?.basics,
      type: (first, patch) =>
        setKept((before) => ({
          ...before,
          [start]: { first, basics: { ...(before[start]?.basics ?? first), ...patch } },
        })),
    };
  };
  return {
    typedFor,
    unsaved: Object.values(kept).some(({ first, basics }) => isTyped(basics, first)),
  };
}
