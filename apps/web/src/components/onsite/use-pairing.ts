"use client";

import type { Language } from "@questify/shared";
import { useState } from "react";
import { useDecision } from "#src/components/inbox/use-decision.ts";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import {
  isWholeCode,
  pairingCode,
  previewOf,
  questsFor,
  refusedCode,
  takesQuest,
  type DevicePreview,
} from "#src/lib/devices.ts";
import type { CategoryView } from "#src/lib/quests.ts";
import { describeProblem } from "#src/lib/sign-in-errors.ts";

type Typed = Readonly<{ code: string; questId: string; name: string }>;

const BLANK: Typed = { code: "", questId: "", name: "" };

/** What is wrong, by the field it is said under. */
type Wrong = Readonly<{ [Name in keyof Typed]?: string | undefined }>;

/**
 * Pairing in two steps (T-309): the code says which screen it is, then the screen gets its quest and its name. Another
 * code is another screen, so what it said goes with the old one; what was typed stays. A code the server refuses at the
 * last moment, because it ran out, leads back to the first step.
 */
export function usePairing({
  language,
  api,
  categories,
  done,
}: Readonly<{
  language: Language;
  api: string;
  categories: readonly CategoryView[];
  done: (says: string) => void;
}>) {
  const t = useTranslator(language);
  const [typed, setTyped] = useState(BLANK);
  const [screen, setScreen] = useState<DevicePreview | null>(null);
  const [wrong, setWrong] = useState<Wrong>({});
  const refuse = (body: unknown): null | undefined => {
    if (!refusedCode(body)) {
      return undefined;
    }
    setScreen(null);
    setWrong({ code: describeProblem(body, language, t).text });
    return null;
  };
  const asks = useChange(language, api, refuse);
  const pairs = useDecision(language, api, done, "", refuse);
  const quests = screen === null ? [] : questsFor(screen.kind, categories);
  // The only one there is needs no choosing.
  const questId = quests.length === 1 ? (quests[0]?.id ?? "") : typed.questId;

  /** The first step: which screen shows this code? */
  const ask = async (): Promise<boolean> => {
    const code = pairingCode(typed.code);
    if (!isWholeCode(code)) {
      setWrong({ code: t("liveOps.pairingWrong") });
      return false;
    }
    const answer = await asks.send({
      method: "POST",
      path: "/devices/preview",
      payload: { code },
    });
    setScreen(previewOf(answer?.body, code) ?? null);
    return answer !== null;
  };
  /** The second step: the screen gets what was chosen for it. */
  const pair = async ({ code, kind }: DevicePreview): Promise<boolean> => {
    const label = typed.name.trim();
    const missing: Wrong = {
      questId: takesQuest(kind) && questId === "" ? t("liveOps.chooseOne") : undefined,
      name: label === "" ? t("liveOps.nameMissing") : undefined,
    };
    setWrong(missing);
    if (Object.values(missing).some((text) => text !== undefined)) {
      return false;
    }
    const payload = { code, kind, questId: takesQuest(kind) ? questId : null, label };
    return pairs.decide({ method: "POST", path: "/devices", payload }, t("devices.done"));
  };
  return {
    typed: { ...typed, questId },
    screen,
    quests,
    wrong,
    busy: asks.busy || pairs.busy,
    /** The code alone is not worth a question: it runs out in minutes and still stands on the screen. */
    unsaved: !pairs.taken && typed.name !== "",
    change: (part: Partial<Typed>) => {
      setTyped((before) => ({ ...before, ...part }));
      const about = Object.keys(part).map((name) => [name, undefined]);
      setWrong((before) => ({ ...before, ...(Object.fromEntries(about) as Wrong) }));
      if (part.code !== undefined) {
        setScreen(null);
      }
    },
    /** Sends the step that is on; false when something in it is wrong. */
    send: () => (screen === null ? ask() : pair(screen)),
  };
}
