"use client";

import { useCallback, useEffect, useState } from "react";
import { readPlayer, type EventPlayer } from "#src/lib/event-players.ts";
import { FROM_A_TIMER, afterChanges, requestJson, type PostResult } from "#src/lib/post-json.ts";
import { waitAsked } from "#src/lib/use-pages.ts";

type Found = Readonly<{
  of: string | null;
  kind: "loading" | "failed" | "ready";
  /** Null when there is no such person in this event (any more). */
  player: EventPlayer | null;
}>;

const LOOKING = { kind: "loading", player: null } as const;

/** One read, which waits and asks once more when the API wants to be left alone for a moment. */
export async function readPatiently(
  path: string,
  quiet: boolean,
  left: () => boolean,
): Promise<PostResult> {
  const ask = () => requestJson("GET", path, undefined, quiet ? FROM_A_TIMER : {});
  const result = await ask();
  const slow = waitAsked(result);
  if (slow === null) {
    return result;
  }
  await new Promise((go) => setTimeout(go, slow));
  return left() ? result : ask();
}

/** What an answer says: who it is, null when the event has nobody by that number, undefined when it says neither. */
function personIn(result: PostResult): EventPlayer | null | undefined {
  if (result.ok) {
    return readPlayer(result.body);
  }
  return result.status === 404 ? null : undefined;
}

/**
 * The one person an address names by their enrollment, read alone, and again right after anything in the event was changed
 * here. `id` is null while nobody has to be looked for.
 */
export function usePerson(api: string, id: string | null) {
  const [found, setFound] = useState<Found>({ of: null, ...LOOKING });
  /** Counts the presses of "Try again". */
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (id === null) {
      return undefined;
    }
    let asked = 0;
    const look = async (quiet: boolean) => {
      asked += 1;
      const mine = asked;
      const left = () => mine !== asked;
      const player = personIn(await readPatiently(`${api}/players/${id}`, quiet, left));
      if (!left()) {
        setFound((now) => {
          if (player !== undefined) {
            return { of: id, kind: "ready", player };
          }
          // Whom an earlier answer brought stays.
          return now.of === id && now.kind === "ready"
            ? now
            : { of: id, kind: "failed", player: null };
        });
      }
    };
    setFound({ of: id, ...LOOKING });
    void look(false);
    const stop = afterChanges(`${api}/`, () => void look(true));
    return () => {
      asked += 1;
      stop();
    };
  }, [api, id, round]);
  const reload = useCallback(() => setRound((count) => count + 1), []);
  const { kind, player } = found.of === id ? found : LOOKING;
  return { state: { kind }, player, reload };
}
