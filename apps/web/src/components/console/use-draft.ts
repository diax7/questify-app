"use client";

import { useState } from "react";

/**
 * What is typed over something that is saved. It ends by itself once the saved one is another: after a save, or when
 * somebody else has changed it.
 */
export function useDraft<Stored, Draft>(
  stored: Stored,
  draftOf: (stored: Stored) => Draft,
): Readonly<{ draft: Draft; put: (draft: Draft) => void; drop: () => void }> {
  const [typed, setTyped] = useState<Readonly<{ from: string; to: Draft }> | null>(null);
  const from = JSON.stringify(stored);
  return {
    draft: typed?.from === from ? typed.to : draftOf(stored),
    put: (to) => setTyped({ from, to }),
    drop: () => setTyped(null),
  };
}
