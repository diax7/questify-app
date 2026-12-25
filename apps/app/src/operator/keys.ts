import { randomUuid } from "#src/api/uuid.ts";
import { decided } from "#src/operator/answers.ts";
import { PENDING_MS } from "#src/operator/station-flow.ts";

/**
 * One key for each thing asked, until the server has answered it: a hand-over or an award that got no answer is asked
 * for again under the same key, so it happens once however often it is tapped. Leaving the page, or operator mode, and
 * coming back changes nothing. Later than ten minutes it is a new wish.
 */
export function createKeys(fresh: () => string = randomUuid, now: () => number = Date.now) {
  const kept = new Map<string, Readonly<{ key: string; at: number }>>();
  return {
    of(what: string): string {
      const before = kept.get(what);
      const key = before !== undefined && now() - before.at < PENDING_MS ? before.key : fresh();
      kept.set(what, { key, at: now() });
      return key;
    },
    /** Forgets the key once the server has said what became of it. */
    answered(what: string, answer: Parameters<typeof decided>[0]): void {
      if (decided(answer)) kept.delete(what);
    },
  };
}

export type Keys = ReturnType<typeof createKeys>;
