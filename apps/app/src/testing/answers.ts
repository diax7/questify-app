import type { LocalizedText } from "@questify/shared";
import type { AuthedResult } from "#src/api/session.ts";

/** An answer of the API with this body. */
export const answered = (body: unknown): AuthedResult => ({
  kind: "ok",
  status: 200,
  body,
  headers: new Headers(),
});

/** An answer of the API that says no, with its reason in both languages; null as from a server on the way to it. */
export const refused = (
  status: number,
  code: string,
  details: Readonly<Record<string, unknown>> = {},
  message: LocalizedText | null = { ar: "خطأ", en: "Error" },
): AuthedResult => ({
  kind: "error",
  status,
  code,
  message,
  details,
  headers: new Headers(),
});

/** A session whose every call ends in this answer. */
export const answering = (answer: AuthedResult) => ({ request: async () => answer });
