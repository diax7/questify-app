"use client";

import type { Language } from "@questify/shared";
import { useState } from "react";
import { useRefusal } from "#src/components/organizer/use-refusal.ts";
import { requestJson, type PostResult } from "#src/lib/post-json.ts";
import { useFocusBack } from "#src/lib/use-focus-back.ts";

/**
 * Asks for something the API must keep no copy of: somebody's full contacts, the file with everything about them, a
 * reviewer's code. Sent without a request key, so every press is a request of its own, and every look at a player's data
 * is written down (T-704). A refusal is said, and gives null.
 */
export function useOnce(language: Language) {
  const refuse = useRefusal(language);
  const [busy, setBusy] = useState(false);
  const pressed = useFocusBack(busy);
  const send = async (path: string, payload: object): Promise<PostResult | null> => {
    pressed();
    setBusy(true);
    const result = await requestJson("POST", path, payload);
    setBusy(false);
    if (!result.ok) {
      refuse(result);
      return null;
    }
    return result;
  };
  return { busy, send };
}
