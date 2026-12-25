import type { JoinField } from "#src/join/join-api.ts";

/** What the player typed, by field id. */
export type Typed = Readonly<Record<string, string>>;

/** The most an answer holds (migration 0028). */
export const ANSWER_MAX = 200;

/** The first required field left empty, in the card's order, so the screen can point at it (FR-130). */
export function firstMissing(fields: readonly JoinField[], typed: Typed): string | undefined {
  return fields.find((field) => field.required && (typed[field.id] ?? "").trim() === "")?.id;
}

/** The answers to send: this card's fields only, trimmed, the empty ones left out. */
export function answersFor(fields: readonly JoinField[], typed: Typed): Record<string, string> {
  const answers: Record<string, string> = {};
  for (const field of fields) {
    const value = (typed[field.id] ?? "").trim();
    if (value !== "") {
      answers[field.id] = value;
    }
  }
  return answers;
}
