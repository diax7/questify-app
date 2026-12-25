"use client";

import { useState } from "react";

/** What opened since the page was loaded: a way back to it finds it open. */
const seen = new Set<string>();

/** Not yet, opening now, or open since before. */
type Phase = "closed" | "open" | "seen";

/**
 * A scene that plays once, as soon as its picture is there. Its styles start it by themselves after a moment, so nothing
 * waits for a script or a slow picture.
 */
export function useOpening(name: string): Readonly<{ phase: Phase; open: () => void }> {
  const [phase, setPhase] = useState<Phase>(() => (seen.has(name) ? "seen" : "closed"));
  const open = () => {
    seen.add(name);
    setPhase((now) => (now === "closed" ? "open" : now));
  };
  return { phase, open };
}
