"use client";

import { useEffect, useState } from "react";
import {
  FIRST_READS,
  LATER_READS,
  OPEN_READS,
  firstSource,
  withLater,
  type PhoneSource,
} from "#src/lib/phone-team.ts";
import { requestJson, type PostResult } from "#src/lib/post-json.ts";

export type PhoneRead =
  | Readonly<{ kind: "loading" }>
  | Readonly<{ kind: "failed" }>
  | Readonly<{ kind: "ready"; source: PhoneSource }>;

/** One round of reads side by side, by the address after the event's own; an open one has its whole address. */
async function gather(
  api: string,
  paths: readonly string[],
): Promise<Readonly<Record<string, PostResult>>> {
  const answers = await Promise.all(
    paths.map((path) => requestJson("GET", path.startsWith("/v1/") ? path : `${api}${path}`)),
  );
  return Object.fromEntries(answers.map((answer, index) => [paths[index] ?? "", answer] as const));
}

/**
 * The event as its team reads it, for the live phone and the form beside it. `api` is the event's own address. The phone
 * can stand after the first round; sponsors, maps, agenda and streak take their places when they come.
 */
export function usePhoneSource(api: string): Readonly<{ read: PhoneRead; retry: () => void }> {
  const [read, setRead] = useState<PhoneRead>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    const run = async () => {
      const source = firstSource(await gather(api, [...FIRST_READS, ...OPEN_READS]));
      if (!current) return;
      setRead(source === undefined ? { kind: "failed" } : { kind: "ready", source });
      if (source === undefined) return;
      const later = await gather(api, LATER_READS);
      if (current) setRead({ kind: "ready", source: withLater(source, later, api) });
    };
    void run();
    return () => {
      current = false;
    };
  }, [api, attempt]);
  return {
    read,
    retry: () => {
      setRead({ kind: "loading" });
      setAttempt((count) => count + 1);
    },
  };
}
