"use client";

import type { Language } from "@questify/shared";
import { useState } from "react";
import { useRefusal, type OwnWords } from "#src/components/organizer/use-refusal.ts";
import { requestJson, type PostResult } from "#src/lib/post-json.ts";
import { useFocusBack } from "#src/lib/use-focus-back.ts";
import { isFinalAnswer, useRequestKey } from "#src/lib/use-request-key.ts";
import { useToast } from "#src/ui/Toast.tsx";

/** A change to something of the event, under the event's address. */
export type Change = Readonly<{
  method: "POST" | "PUT" | "PATCH" | "DELETE";
  path: string;
  payload?: object;
}>;

/**
 * One change to something of the event. The same press after a dropped answer is the same request, and a refusal is
 * said, in the page's `own` words where it has some. `send` leaves what is said after it to the page; `change` says it.
 * Both resolve to the API's answer, or null when it was refused, and both end the "Undo" of the press before: it is only
 * ever about the last one. `carry` is a `send` for whoever has counted the press already (`useLiveChange`).
 */
export function useChange(language: Language, api: string, own?: OwnWords) {
  const refuse = useRefusal(language, own);
  const keys = useRequestKey();
  const { say, saved, pressed: isPressed } = useToast();
  const [busy, setBusy] = useState(false);
  const pressed = useFocusBack(busy);
  const carry = async ({ method, path, payload }: Change): Promise<PostResult | null> => {
    pressed();
    setBusy(true);
    const signature = JSON.stringify([method, path, payload]);
    const result = await requestJson(method, `${api}${path}`, payload, {
      "idempotency-key": keys.keyFor(signature),
    });
    if (isFinalAnswer(result)) {
      keys.forget();
    }
    setBusy(false);
    if (!result.ok) {
      refuse(result, "sent");
      return null;
    }
    return result;
  };
  const send = (asked: Change): Promise<PostResult | null> => {
    isPressed();
    return carry(asked);
  };
  /** Without `says` the message is the plain "Saved"; `undo` gives it the opposite call. */
  const change = async (
    asked: Change,
    says?: string,
    undo?: () => void,
  ): Promise<PostResult | null> => {
    const isLast = isPressed();
    const result = await carry(asked);
    const back = isLast() ? undo : undefined;
    if (result !== null && says === undefined) {
      saved(back);
    } else if (result !== null && says !== undefined) {
      say(says, back);
    }
    return result;
  };
  return { busy, send, carry, change };
}
