"use client";

import type { Language } from "@questify/shared";
import { useRef, useState } from "react";
import { useChange, type Change } from "#src/components/organizer/use-change.ts";
import { ReauthDialog } from "#src/components/ReauthDialog.tsx";
import { errorCodeOf } from "#src/lib/sign-in-errors.ts";

/** A change, and what follows once the server has taken it. */
type Asked = Readonly<{ change: Change; done: () => void }>;

/**
 * A change that only a fresh sign-in may make (ADR-859): when the API asks for one, the code from an email comes in
 * between, and then the same change is sent again. Draw `dialog` once.
 */
export function useFreshChange(language: Language, api: string) {
  const last = useRef<Asked | null>(null);
  const [waiting, setWaiting] = useState<Asked | null>(null);
  const { busy, send } = useChange(language, api, (body) => {
    if (errorCodeOf(body) !== "reauth_required") {
      return undefined;
    }
    setWaiting(last.current);
    return null;
  });
  /** Whether the server has taken it at once; after the code `done` alone tells. */
  const make = async (change: Change, done: () => void): Promise<boolean> => {
    last.current = { change, done };
    const taken = (await send(change)) !== null;
    if (taken) {
      done();
    }
    return taken;
  };
  const dialog =
    waiting === null ? null : (
      <ReauthDialog
        language={language}
        cancel={() => setWaiting(null)}
        confirmed={async () => {
          setWaiting(null);
          await make(waiting.change, waiting.done);
        }}
      />
    );
  return { busy, make, dialog };
}
