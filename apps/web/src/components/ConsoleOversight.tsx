"use client";

import type { Language } from "@questify/shared";
import { useState } from "react";
import { translatorFor } from "#src/lib/language.ts";
import type { PostResult } from "#src/lib/post-json.ts";
import { describeProblem } from "#src/lib/sign-in-errors.ts";
import { Notice } from "#src/ui/Feedback.tsx";

export const keyed = () => ({ "idempotency-key": crypto.randomUUID() });

/** Runs one write: busy while it runs, the API's own words when it is refused, `onDone` when it is not. */
export function useWrite(language: Language, onDone: (done: string) => void) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const run = async (work: () => Promise<PostResult>, done: string): Promise<boolean> => {
    setBusy(true);
    const result = await work();
    setBusy(false);
    setProblem(
      result.ok ? null : describeProblem(result.body, language, translatorFor(language)).text,
    );
    if (result.ok) {
      onDone(done);
    }
    return result.ok;
  };
  return { busy, problem, run };
}

export function Problem({ problem }: Readonly<{ problem: string | null }>) {
  return problem === null ? null : (
    <Notice tone="danger" role="alert">
      {problem}
    </Notice>
  );
}
