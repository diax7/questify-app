import { useEffect, useRef, useState } from "react";
import { sounds } from "#src/platform/sound.ts";

/** How long the fennec celebrates a lantern that just caught light. */
export const CHEER_MS = 2400;

type Lit = Readonly<{ done: number; lit: number }>;

/**
 * True for a moment after another finished quest, with the sound of a lantern when it lit one. Never as Home opens: the
 * first answer (`now` is null before it) only tells where the player stands.
 */
export function useJustLit(now: Lit | null): boolean {
  const before = useRef<Lit | null>(null);
  const [cheers, setCheers] = useState(false);
  const done = now?.done;
  const lit = now?.lit;
  useEffect(() => {
    if (done === undefined || lit === undefined) return undefined;
    const was = before.current;
    before.current = { done, lit };
    if (was !== null && lit > was.lit) sounds.cue("light");
    if (was === null || done <= was.done) return undefined;
    setCheers(true);
    const timer = setTimeout(() => setCheers(false), CHEER_MS);
    return () => clearTimeout(timer);
  }, [done, lit]);
  return cheers;
}
