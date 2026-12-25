import {
  MESSAGES,
  SETUP_STEPS,
  interpolate,
  isUsableOverride,
  goToStep,
  restartSetup,
  setupReadSchema,
  stepNumber,
  type EventTerms,
  type Language,
  type MessageKey,
  type Overrides,
  type SetupProgress,
  type SetupStep,
} from "@questify/shared";
import { wordsFor, type Translate } from "#src/lib/language.ts";

/** The dashboard page a step also has, as its address after the event's own (the page's "Explain this" opens the step). */
export const STEP_PAGES: Readonly<Record<string, SetupStep>> = {
  details: "basics",
  joining: "join",
  quests: "quests",
  rewards: "rewards",
  prizes: "rewards",
  sponsors: "sponsors",
  "big-screen": "screens",
  operators: "screens",
  maps: "look",
  sessions: "look",
  announcements: "messages",
};

/** The step an event page explains, or undefined when the page has none. */
export const stepOfPage = (slug: string): SetupStep | undefined => STEP_PAGES[slug];

/** The name of a step in the wizard's words (editable in the translation store). */
export const stepNameKey = (step: SetupStep): MessageKey => `wizard.${step}.name`;

/** The address of an event's guided setup, opened at a step; `only` shows that step alone (FR-1756, "Explain this"). */
export function setupPath(
  base: Readonly<{ language: Language; organizerId: string; eventId: string }>,
  open?: Readonly<{ step: SetupStep; only?: boolean; from?: string }>,
): string {
  const path = `/${base.language}/organizers/${base.organizerId}/events/${base.eventId}/setup`;
  if (open === undefined) {
    return path;
  }
  const only = open.only === true ? "&only=1" : "";
  return `${path}?step=${open.step}${only}${open.from === undefined ? "" : `&from=${open.from}`}`;
}

/** The step a `?step=` value names, or undefined for a name that is not a step. */
export function stepOfQuery(value: string | null): SetupStep | undefined {
  return SETUP_STEPS.find((step) => step === value);
}

/** Checks the API's answer to `GET …/setup`, so a changed API shows the error state instead of a broken wizard. */
export function readSetup(body: unknown): SetupProgress | undefined {
  const read = setupReadSchema.safeParse(body);
  if (!read.success) {
    return undefined;
  }
  const { currentStep, steps, finished } = read.data.setup;
  return { currentStep, steps, finished };
}

/**
 * Where the interview opens: at the step the address names, or where it was left. One that was finished or skipped starts
 * over with what each step decided before (FR-1756); nothing of that is saved until a step is decided.
 */
export function openedAt(saved: SetupProgress, startAt: SetupStep | undefined): SetupProgress {
  const progress = saved.finished ? restartSetup(saved) : saved;
  return startAt === undefined ? progress : goToStep(progress, stepNumber(startAt));
}

/**
 * The wizard's translator: the text an admin changed in the translation store when there is a usable one for the key
 * (not blank, the shipped placeholders), else the shipped text, with the event's words filled in (FR-1757, FR-1768).
 */
export function withOverrides(
  base: Translate,
  language: Language,
  terms: EventTerms,
  overrides: Overrides,
): Translate {
  const words = wordsFor(terms, language);
  return (key, params) => {
    const stored = overrides[language][key];
    if (stored !== undefined && isUsableOverride(MESSAGES, key, language, stored)) {
      return interpolate(stored, { ...words, ...params }, language);
    }
    return base(key, params);
  };
}

/** The single-step view of step number `target` (1 to 10) from another single-step view, keeping the page Done returns to. */
export function alonePath(
  base: Readonly<{ language: Language; organizerId: string; eventId: string }>,
  target: number,
  from: string | undefined,
): string {
  const step = SETUP_STEPS[target - 1] ?? "basics";
  return setupPath(base, from === undefined ? { step, only: true } : { step, only: true, from });
}
