"use client";

import type { AdminDailyQuestion, Language } from "@questify/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  API,
  questifyDayOf,
  readDailyConsole,
  readQuestions,
  refusalOf,
  scheduleRange,
  touchesBank,
} from "#src/lib/console-daily.ts";
import { translatorFor } from "#src/lib/language.ts";
import { requestJson } from "#src/lib/post-json.ts";
import { describeProblem } from "#src/lib/sign-in-errors.ts";
import { afterRead, useConsoleRead, type ConsoleRead } from "#src/lib/use-console-read.ts";

const BANK_PAGE = 100;
/** A safety stop for the bank's pages (5,000 questions); the bank is filled by hand. */
const BANK_PAGES_MAX = 50;

/** The words for a failed call: this page's own for the daily refusals, else the API's message. */
export function problemText(body: unknown, language: Language): string {
  const t = translatorFor(language);
  const refusal = refusalOf(body);
  return refusal === undefined
    ? describeProblem(body, language, t).text
    : t(refusal.key, refusal.params);
}

/** Every question of the bank, newest first, page after page; undefined when one of them did not come. */
async function loadBank(): Promise<readonly AdminDailyQuestion[] | undefined> {
  const questions: AdminDailyQuestion[] = [];
  for (let page = 0; page < BANK_PAGES_MAX; page += 1) {
    const last = questions.at(-1);
    const before = last === undefined ? "" : `&before=${last.id}`;
    const result = await requestJson("GET", `${API}/questions?limit=${BANK_PAGE}${before}`);
    const read = result.ok ? readQuestions(result.body) : undefined;
    if (read === undefined) {
      return undefined;
    }
    questions.push(...read);
    if (read.length < BANK_PAGE) {
      break;
    }
  }
  return questions;
}

/** The whole question bank: a challenge is put together from any of them. */
function useQuestionBank() {
  const [state, setState] = useState<ConsoleRead<readonly AdminDailyQuestion[]>>({
    kind: "loading",
  });
  const load = useCallback(async (quiet: boolean) => {
    const questions = await loadBank();
    setState((before) => afterRead(before, questions, quiet));
  }, []);
  const asked = useRef(false);
  useEffect(() => {
    // Once per page, also under Strict Mode's double effect.
    if (!asked.current) {
      asked.current = true;
      void load(false);
    }
  }, [load]);
  return {
    state,
    reload: useCallback(() => load(false), [load]),
    refresh: useCallback(() => load(true), [load]),
  };
}

/**
 * The daily content as its page reads it (T-406c): the schedule with how far it reaches, and the question bank. After a
 * change the page tells `changed` what it wrote, and what that touched is read again.
 */
export function useDaily() {
  const [today] = useState(() => questifyDayOf(new Date()));
  const { from, to } = scheduleRange(today);
  const path = `${API}?from=${from}&to=${to}`;
  const schedule = useConsoleRead(path, readDailyConsole);
  const bank = useQuestionBank();
  const changed = async (written: string): Promise<void> => {
    await Promise.all([schedule.refresh(), touchesBank(written) ? bank.refresh() : null]);
  };
  return { today, path, schedule, bank, changed };
}

export type Daily = ReturnType<typeof useDaily>;
