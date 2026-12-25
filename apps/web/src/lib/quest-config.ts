import { MEET_DAILY_CAP, type Language, type QuestType } from "@questify/shared";
import type { FormStep, QuestDraft } from "#src/lib/quests.ts";

/**
 * What each kind of quest holds of its own (its `config`), as the form changes it: a vote's options, a quiz's questions,
 * a stamp card's steps. Every one of a list has an id from the moment it is written.
 */
export type Config = Readonly<Record<string, unknown>>;
export type Words = Readonly<{ ar?: string; en?: string }>;
export type Item = Readonly<{ id: string; text: Words; image?: string }>;
export type QuizQuestion = Item & Readonly<{ choices: readonly Item[]; right: string }>;

export const SURVEY_KINDS = ["choice", "rating", "text"] as const;
export type SurveyKind = (typeof SURVEY_KINDS)[number];
export type SurveyQuestion = Item &
  Readonly<{ kind: SurveyKind; required: boolean; choices?: readonly Item[] }>;

/** How many of a list a kind takes. */
export const MOST = { options: 10, questions: 20, answers: 6, choices: 10 } as const;
export const LEAST_CHOICES = 2;

const newId = (): string => crypto.randomUUID();
export const newItem = (): Item => ({ id: newId(), text: {} });
const twoItems = (): readonly Item[] => [newItem(), newItem()];

export const newQuizQuestion = (): QuizQuestion => {
  const choices = twoItems();
  return { ...newItem(), choices, right: choices[0]?.id ?? "" };
};

/** A question everybody answers, with two choices. */
export const newSurveyQuestion = (): SurveyQuestion => ({
  ...newItem(),
  kind: "choice",
  required: true,
  choices: twoItems(),
});

/** Letters and digits nobody mixes up when a code is read from a wall. */
const CODE_SIGNS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 6;

/** A code for players to type, made up. */
export const newCode = (): string =>
  Array.from(
    crypto.getRandomValues(new Uint32Array(CODE_LENGTH)),
    (number) => CODE_SIGNS[number % CODE_SIGNS.length],
  ).join("");

/** What a new quest of each kind starts with. */
const STARTS: Readonly<Partial<Record<QuestType, () => Config>>> = {
  vote: () => ({ options: twoItems() }),
  quiz: () => ({ questions: [newQuizQuestion()], timerSeconds: null }),
  survey: () => ({ questions: [newSurveyQuestion()] }),
  share: () => ({ message: {} }),
  passport: () => ({ needed: 1, steps: [newItem()] }),
  meet: () => ({ dailyCap: MEET_DAILY_CAP.default }),
  game: () => ({ game: "memory_match", level: "easy", attempts: 1, cooldownMinutes: null }),
};

export const startingConfig = (type: QuestType): Config => STARTS[type]?.() ?? {};

/** A list of the config; empty when it holds none. */
export const listIn = <One extends Item>(config: Config, key: string): readonly One[] =>
  Array.isArray(config[key]) ? (config[key] as readonly One[]) : [];

export const wordsIn = (value: unknown): Words =>
  typeof value === "object" && value !== null ? (value as Words) : {};

/** The text with one language changed; an emptied one is left out, as the API wants it. */
export function withWords(text: Words, language: Language, value: string): Words {
  const { [language]: _old, ...other } = text;
  return value === "" ? other : { ...other, [language]: value };
}

export function without(config: Config, key: string): Config {
  const { [key]: _gone, ...rest } = config;
  return rest;
}

/** The list with one of it changed. */
export const changed = <One extends Item>(
  list: readonly One[],
  id: string,
  change: Partial<One>,
): readonly One[] => list.map((one) => (one.id === id ? { ...one, ...change } : one));

/** A question with other answers: when the right one is gone, the first takes its place. */
export const withAnswers = (question: QuizQuestion, choices: readonly Item[]): QuizQuestion => ({
  ...question,
  choices,
  right: choices.some(({ id }) => id === question.right) ? question.right : (choices[0]?.id ?? ""),
});

/** A question of another kind: only one to choose from has choices. */
export function withKind(question: SurveyQuestion, kind: SurveyKind): SurveyQuestion {
  const { choices, ...rest } = question;
  return kind === "choice" ? { ...rest, kind, choices: choices ?? twoItems() } : { ...rest, kind };
}

/** A stamp card with other steps: one that asks for all of them still does, and none asks for more than it has. */
export function withSteps(config: Config, steps: readonly Item[]): Config {
  const before = listIn(config, "steps").length;
  const needed = typeof config["needed"] === "number" ? config["needed"] : 1;
  return {
    ...config,
    steps,
    needed: needed === before ? steps.length : Math.min(needed, steps.length),
  };
}

/** What a kind does not hand on to a copy: its secret code (ADR-891), and that a step of it is saved. */
const COPIES: Readonly<Partial<Record<QuestType, (config: Config) => Config>>> = {
  enter_code: (config) => without(config, "code"),
  passport: (config) => ({
    ...config,
    steps: listIn<FormStep>(config, "steps").map(({ id, text }) => ({ id, text })),
  }),
};

/** A copy of a quest to start a new one from: nothing that has happened to the first one happened to it. */
export function copyOf(draft: QuestDraft): QuestDraft {
  const { config, type, flash } = draft;
  return {
    ...draft,
    config: COPIES[type]?.(config) ?? config,
    pollSent: false,
    flashRunning: false,
    firstBonusSaved: null,
    firstBonusStop: false,
    // The hours of a flash quest are the ones it ran in: its copy waits to be launched.
    ...(flash ? { opensAt: "", closesAt: "", visible: false } : {}),
  };
}
