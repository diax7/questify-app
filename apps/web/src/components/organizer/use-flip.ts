"use client";

import type { Language } from "@questify/shared";
import { useEffect, useState } from "react";
import { useChange } from "#src/components/organizer/use-change.ts";

/**
 * A switch of the event that is saved at once: it stands where it was put, goes back when the server refuses, and its
 * message can take it back, unless the page asked before it. `on` is what the server last said, `payload` how it hears
 * the new value.
 */
export function useFlip(
  language: Language,
  api: string,
  setting: Readonly<{ path: string; on: boolean; payload: (on: boolean) => object }>,
) {
  const { busy, change } = useChange(language, api);
  const [asked, setAsked] = useState<boolean | null>(null);
  const { path, on, payload } = setting;
  useEffect(() => setAsked(null), [on]);
  const flip = async (next: boolean, wasAsked = false): Promise<void> => {
    setAsked(next);
    const undo = wasAsked ? undefined : () => void flip(!next);
    const kept = await change({ method: "PUT", path, payload: payload(next) }, undefined, undo);
    if (kept === null) {
      setAsked(null);
    }
  };
  return { on: asked ?? on, busy, flip };
}
