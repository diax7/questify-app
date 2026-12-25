"use client";

import { NO_OVERRIDES, readOverrides, type SetupProgress, type SetupStep } from "@questify/shared";
import { useMemo, useState } from "react";
import { eventApi, type EventInfo } from "#src/components/organizer/EventScope.tsx";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useEventTerms, useTranslator } from "#src/components/TermsScope.tsx";
import type { Translate } from "#src/lib/language.ts";
import { openedAt, readSetup, withOverrides } from "#src/lib/setup.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";

export type SetupWizardState = Readonly<{
  /** Where the interview stands; null while that is read, and when it could not be. */
  progress: SetupProgress | null;
  failed: boolean;
  retry: () => void;
  /** The interview's words: the shipped texts with what an admin changed laid over them (FR-1757). */
  t: Translate;
  busy: boolean;
  /** Saves the progress as given, the last save wins (FR-1754); true when it was saved. */
  save: (next: SetupProgress) => Promise<boolean>;
}>;

/**
 * What the guided setup reads and saves itself: only how far it has come, and its words. Everything a step asks for is
 * read and saved by the part that shows it, so a step that is opened again shows what the event has now (FR-1753). Texts
 * that cannot be read leave the shipped ones.
 */
export function useSetupWizard(info: EventInfo, startAt: SetupStep | undefined): SetupWizardState {
  const { language } = info;
  const api = eventApi(info);
  const shipped = useTranslator(language);
  const terms = useEventTerms();
  const setup = useConsoleRead(`${api}/setup`, readSetup);
  const texts = useConsoleRead("/v1/translations", readOverrides);
  const { busy, send } = useChange(language, api);
  const [moved, setMoved] = useState<SetupProgress | null>(null);
  const overrides = texts.state.kind === "ready" ? texts.state.value : NO_OVERRIDES;
  const t = useMemo(
    () => withOverrides(shipped, language, terms, overrides),
    [shipped, language, terms, overrides],
  );
  // It opens with its words, so no text changes under the eyes of the person who reads it.
  const read =
    setup.state.kind === "ready" && texts.state.kind !== "loading" ? setup.state.value : null;
  return {
    progress: moved ?? (read === null ? null : openedAt(read, startAt)),
    failed: setup.state.kind === "failed",
    retry: () => void setup.reload(),
    t,
    busy,
    save: async (next) => {
      const answer = await send({ method: "PUT", path: "/setup", payload: next });
      if (answer === null) {
        return false;
      }
      setMoved(readSetup(answer.body) ?? next);
      return true;
    },
  };
}
