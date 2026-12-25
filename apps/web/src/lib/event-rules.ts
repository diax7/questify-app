import type { Language, OfficialRules } from "@questify/shared";

import { isRecord } from "#src/lib/is-record.ts";
import { translatorFor } from "#src/lib/language.ts";
import { askDoor, eventDoor, isEventCode, type EventRequest } from "#src/lib/public-door.ts";
import { waitOf } from "#src/lib/retry-after.ts";

/** The answer of `GET /v1/public/events/{code}/rules` (FR-1707, ADR-165), or why there is none. */
export type RulesResult =
  | Readonly<{ kind: "found"; rules: OfficialRules }>
  | Readonly<{ kind: "not_found" }>
  | Readonly<{ kind: "throttled"; wait: number | null }>
  | Readonly<{ kind: "unavailable" }>;

const isLines = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((line) => typeof line === "string");
const isText = (value: unknown): value is string | null =>
  value === null || typeof value === "string";

const isBlock = (value: unknown): boolean =>
  value === null || (isRecord(value) && isLines(value["ar"]) && isLines(value["en"]));
const isTextPair = (value: unknown): boolean =>
  isRecord(value) && isText(value["ar"]) && isText(value["en"]);

/** Reads the rules answer; undefined when it is not one. */
export function readRules(body: unknown): OfficialRules | undefined {
  const rules =
    typeof body === "object" && body !== null
      ? (body as Record<string, unknown>)["rules"]
      : undefined;
  if (typeof rules !== "object" || rules === null) {
    return undefined;
  }
  const { block, text } = rules as Record<string, unknown>;
  return isBlock(block) && isTextPair(text) ? (rules as OfficialRules) : undefined;
}

/** Reads one event's official rules by its code. */
export async function fetchRules(request: EventRequest): Promise<RulesResult> {
  if (!isEventCode(request.code)) {
    return { kind: "not_found" };
  }
  try {
    return await rulesResultOf(await askDoor(request, `${eventDoor(request.code)}/rules`));
  } catch {
    return { kind: "unavailable" };
  }
}

/** What the API's answer means: not found, throttled, the rules, or unavailable for anything else. */
async function rulesResultOf(response: Response): Promise<RulesResult> {
  if (response.status === 404) {
    return { kind: "not_found" };
  }
  if (response.status === 429) {
    return { kind: "throttled", wait: await waitOf(response) };
  }
  const rules = response.ok ? readRules(await response.json().catch(() => undefined)) : undefined;
  return rules === undefined ? { kind: "unavailable" } : { kind: "found", rules };
}

/** The organizer's own text in the page's language, else the other one; null when there is none. */
export const organizerTextIn = (rules: OfficialRules, language: Language): string | null =>
  rules.text[language] ?? rules.text[language === "ar" ? "en" : "ar"];

/** The fixed block's lines in the page's language; null when the answer is not the rules or has no block. */
export const rulesLinesOf = (result: RulesResult, language: Language): readonly string[] | null =>
  result.kind === "found" && result.rules.block !== null ? result.rules.block[language] : null;

/** One of the block's lines as it is drawn. The words are the line's own in every case. */
export type Clause =
  | Readonly<{ kind: "plain" | "winners"; line: string }>
  /** "Rank 1:" and the prize it goes to. */
  | Readonly<{ kind: "place"; line: string; ranks: string; prize: string }>;

/** What the rules write before a prize's name, in both of its forms (`results/rules.ts`). */
function placeLine(language: Language): RegExp {
  const t = translatorFor(language);
  const rank = String.raw`\d+`;
  const one = t("rules.prizeOne", { rank, prize: "" });
  const range = t("rules.prizeRange", { from: rank, to: rank, prize: "" });
  return new RegExp(`^(${one.trim()}|${range.trim()}) (.+)$`, "su");
}

/** The block's lines, and which of them say who wins what: the number of winners and the prizes right after it. */
export function clausesOf(lines: readonly string[], language: Language): readonly Clause[] {
  const shape = placeLine(language);
  const clauses = lines.map((line): Clause => {
    const [, ranks, prize] = shape.exec(line) ?? [];
    return ranks === undefined || prize === undefined
      ? { kind: "plain", line }
      : { kind: "place", line, ranks, prize };
  });
  const first = clauses.findIndex(({ kind }) => kind === "place");
  return clauses.map((clause, at) =>
    at === first - 1 ? { kind: "winners", line: clause.line } : clause,
  );
}

/** Short forms that stand before what they belong to, in small letters: their dot ends no sentence. */
const SHORT_FORMS = new Set(
  "mrs prof eng vs approx max min tel mon tue wed thu fri sat sun jan feb mar apr jun jul aug sep sept oct nov dec".split(
    " ",
  ),
);

/**
 * Whether what stands so far needs the words after it: a condition's number ("2."), an initial or a title («د.», «ود.»,
 * "St."), or another short form ("Dec. 29").
 */
function goesOn(begun: string): boolean {
  if (!/\p{L}/u.test(begun)) return true;
  const last = /[\p{L}\p{M}\p{N}'’]+(?=\.$)/u.exec(begun)?.[0] ?? "";
  return /^(?:\u0648?\p{L}|\p{Lu}\p{Ll})$/u.test(last) || SHORT_FORMS.has(last.toLowerCase());
}

/**
 * The organizer's text as its conditions: one paragraph is broken after each sentence, and a text with line breaks of its
 * own stays as it was typed. In doubt two sentences share a line, rather than one being torn.
 */
export function conditionsOf(text: string, language: Language): readonly string[] {
  if (/\n/u.test(text.trim())) return [text];
  const pieces = new Intl.Segmenter(language, { granularity: "sentence" }).segment(text);
  const conditions: string[] = [];
  let begun = "";
  for (const { segment } of pieces) {
    begun += segment;
    if (!goesOn(begun.trim())) {
      conditions.push(begun.trim());
      begun = "";
    }
  }
  return begun.trim() === "" ? conditions : [...conditions, begun.trim()];
}
