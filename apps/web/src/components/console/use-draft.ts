"use client";

import { useState } from "react";
import { laidOver, type Typed } from "#src/lib/laid-over.ts";

/**
 * What is typed over something that is saved. When the saved one is another by now, because somebody else has changed it,
 * nothing typed is lost: it is laid over the new one (`over`), and the rest follows. `drop` ends it, also after a save.
 */
export function useDraft<Stored, Draft>(
  stored: Stored,
  draftOf: (stored: Stored) => Draft,
  over: (typed: Typed<Draft>, saved: Draft) => Draft = laidOver,
): Readonly<{ draft: Draft; put: (draft: Draft) => void; drop: () => void }> {
  const [typed, setTyped] = useState<Typed<Draft> | null>(null);
  const saved = draftOf(stored);
  return {
    draft: typed === null ? saved : over(typed, saved),
    put: (to) => setTyped({ from: saved, to }),
    drop: () => setTyped(null),
  };
}
