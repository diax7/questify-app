import { LEGAL_DOCUMENT_IDS, LEGAL_VERSION, type LegalInForce } from "@questify/shared";
import { isRecord } from "#src/lib/is-record.ts";

const IDS = new Set<unknown>(LEGAL_DOCUMENT_IDS);

const isInForce = (row: unknown): row is LegalInForce[number] =>
  isRecord(row) &&
  IDS.has(row["document"]) &&
  typeof row["version"] === "string" &&
  LEGAL_VERSION.test(row["version"]) &&
  typeof row["publishedAt"] === "string";

/** The documents in force (`GET /v1/legal`, `legalInForceSchema`), read by hand: the sign-up page stays light. */
export function readLegalInForce(body: unknown): LegalInForce | undefined {
  const documents = isRecord(body) ? body["documents"] : undefined;
  return Array.isArray(documents) && documents.every(isInForce) ? documents : undefined;
}
