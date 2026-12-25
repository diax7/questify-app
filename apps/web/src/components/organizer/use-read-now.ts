"use client";

import type { Language } from "@questify/shared";
import { useRefusal } from "#src/components/organizer/use-refusal.ts";
import { requestJson } from "#src/lib/post-json.ts";

/**
 * What the server has at this moment, for a change that sends a thing whole: somebody else may have changed the rest of it
 * since the page was read. Null when there was no answer, and that is said.
 */
export function useReadNow<T>(
  language: Language,
  path: string,
  read: (body: unknown) => T | undefined,
): () => Promise<T | null> {
  const refuse = useRefusal(language);
  return async () => {
    const answer = await requestJson("GET", path);
    const value = answer.ok ? read(answer.body) : undefined;
    if (value === undefined) {
      refuse(answer);
      return null;
    }
    return value;
  };
}
