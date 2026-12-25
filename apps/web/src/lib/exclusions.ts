import { isRecord } from "#src/lib/is-record.ts";
import { errorCodeOf } from "#src/lib/sign-in-errors.ts";

export const EXCLUSION_KINDS = ["phone", "email_domain"] as const;
export type ExclusionKind = (typeof EXCLUSION_KINDS)[number];

/** Somebody the ranking leaves out (FR-319): a phone, which the API shows by its last digits, or an email domain. */
export type Exclusion = Readonly<{ id: string; kind: ExclusionKind; value: string }>;

/** The whole list, as the API answers it; undefined for another shape. */
export function readExclusions(body: unknown): readonly Exclusion[] | undefined {
  return isRecord(body) && Array.isArray(body["exclusions"])
    ? (body["exclusions"] as readonly Exclusion[])
    : undefined;
}

/** Whether the API refused what was typed, so the words belong under the field. */
export const refusedValue = (body: unknown): boolean => errorCodeOf(body) === "invalid_exclusion";
