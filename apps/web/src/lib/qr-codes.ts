import type { Language } from "@questify/shared";
import { findsText } from "#src/lib/find-text.ts";
import { isRecord } from "#src/lib/is-record.ts";
import { textFor } from "#src/lib/quests.ts";

/** The codes an event prints (FR-305, FR-1711): how the API lists them, and how the page finds, names and replaces one. */

type Text = Readonly<{ ar: string | null; en: string | null }>;

/** One code to print. */
export type PrintedCode = Readonly<{
  /** A quest's own code, a step's of its passport, or the secret one that brings a hidden stage to light. */
  kind: "quest" | "step" | "secret";
  /** What it belongs to, by its kind. */
  id: string;
  /** The quest whose code it is, the passport of a step too; null for a stage's secret code. */
  questId: string | null;
  stageId: string;
  stage: Text;
  /** The quest's title; a secret code carries its stage's name. */
  title: Text;
  step: Text | null;
  /** One more with every replacement. A print of an earlier one no longer works. */
  version: number;
  url: string;
}>;

/** A quest's or a step's code in `GET …/codes`. */
type QuestCode = Readonly<{
  questId: string;
  categoryId: string;
  category: Text;
  title: Text;
  stepId: string | null;
  step: Text | null;
  version: number;
  url: string;
}>;

/** A hidden stage's secret code in the same answer (T-304c). */
type SecretCode = Readonly<{ categoryId: string; category: Text; version: number; url: string }>;

const ofQuest = (row: QuestCode): PrintedCode => ({
  kind: row.stepId === null ? "quest" : "step",
  id: row.stepId ?? row.questId,
  questId: row.questId,
  stageId: row.categoryId,
  stage: row.category,
  title: row.title,
  step: row.step,
  version: row.version,
  url: row.url,
});

const ofStage = (row: SecretCode): PrintedCode => ({
  kind: "secret",
  id: row.categoryId,
  questId: null,
  stageId: row.categoryId,
  stage: row.category,
  title: row.category,
  step: null,
  version: row.version,
  url: row.url,
});

/** The codes of an answer, stage by stage as on the trail, a hidden stage's secret code before those of its quests. */
export function readCodes(body: unknown): readonly PrintedCode[] | undefined {
  if (!isRecord(body) || !Array.isArray(body["codes"]) || !Array.isArray(body["secrets"])) {
    return undefined;
  }
  const quests = (body["codes"] as QuestCode[]).map(ofQuest);
  const secrets = (body["secrets"] as SecretCode[]).map(ofStage);
  const stages = new Set([...quests, ...secrets].map(({ stageId }) => stageId));
  return [...stages].flatMap((stage) =>
    [...secrets, ...quests].filter(({ stageId }) => stageId === stage),
  );
}

/** The stages that have codes, each with how many, in the order of the trail. */
export function stagesOf(
  codes: readonly PrintedCode[],
): readonly Readonly<{ id: string; name: Text; count: number }>[] {
  const stages = new Map(codes.map(({ stageId, stage }) => [stageId, stage] as const));
  return [...stages].map(([id, name]) => ({
    id,
    name,
    count: codes.filter(({ stageId }) => stageId === id).length,
  }));
}

/** The stage the filter shows; null for every one of them, which a stage nobody knows, from an old address, is too. */
export const stageShown = (codes: readonly PrintedCode[], show: string): string | null =>
  codes.some(({ stageId }) => stageId === show) ? show : null;

/** Those of one stage, or of all, that a search finds: codes, and the quests that have none to print. */
export const foundIn = <One extends Pick<PrintedCode, "stageId" | "stage" | "title" | "step">>(
  list: readonly One[],
  { stage: shown, query }: Readonly<{ stage: string | null; query: string }>,
): readonly One[] =>
  list.filter(
    ({ stageId, title, step, stage }) =>
      (shown === null || stageId === shown) &&
      findsText(query, [title.ar, title.en, step?.ar, step?.en, stage.ar, stage.en]),
  );

/** "Souk stamp passport - Pottery corner": the name of a code, for a file and for a screen reader. */
export const nameOfCode = (
  { title, step }: Pick<PrintedCode, "title" | "step">,
  language: Language,
): string =>
  [title, step]
    .map((text) => (text === null ? "" : textFor(text, language)))
    .filter((text) => text !== "")
    .join(" - ");

const SIGN = "code-";

/** Names a code's sign on the page, or the line of a quest that has none, for a link that leads to it. */
export const signId = ({ id }: Pick<PrintedCode, "id">): string => `${SIGN}${id}`;

/** The way to a sign: by its own id, or by its quest's or its stage's. `pages` is the address of the event's pages. */
export const signHref = (pages: string, id: string): string => `${pages}/codes#${signId({ id })}`;

/** The code an address asks for: by its own id, or by its quest's, which for a passport is the first of its steps. */
export function codeAt(codes: readonly PrintedCode[], hash: string): PrintedCode | undefined {
  const asked = (id: string | null) => id !== null && hash === `#${signId({ id })}`;
  return codes.find(({ id }) => asked(id)) ?? codes.find(({ questId }) => asked(questId));
}

/** What an address leads to on the page, by its name there: a sign, or the line of a quest without one. */
export function signAt(codes: readonly PrintedCode[], hash: string): string | null {
  const code = codeAt(codes, hash);
  if (code !== undefined) {
    return signId(code);
  }
  return hash.startsWith(`#${SIGN}`) ? hash.slice(1) : null;
}

const REPLACE: Readonly<Record<PrintedCode["kind"], (id: string) => string>> = {
  quest: (id) => `/quests/${id}/qr/regenerate`,
  step: (id) => `/steps/${id}/qr/regenerate`,
  secret: (id) => `/categories/${id}/reveal/regenerate`,
};

/** Makes a code new: every print of the old one stops working at once (FR-1711). */
export const replaceCode = ({ kind, id }: PrintedCode) =>
  ({ method: "POST", path: REPLACE[kind](id) }) as const;
