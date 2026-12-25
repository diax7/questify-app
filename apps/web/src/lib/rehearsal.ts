import { isRecord } from "#src/lib/is-record.ts";

/** What rehearsal wrote, or what an erase removed (T-211). */
export type RehearsalCounts = Readonly<{
  accounts: number;
  completions: number;
  points: number;
  reservations: number;
  flags: number;
}>;

/** The team's rehearsal card (GET …/events/{id}/rehearsal). */
export type RehearsalView = Readonly<{
  code: string | null;
  open: boolean;
  cap: number;
  now: RehearsalCounts;
  firstPlayAt: string | null;
  erasedAt: string | null;
  erased: RehearsalCounts | null;
  wipedAtGoLive: string | null;
}>;

const COUNT_KEYS = ["accounts", "completions", "points", "reservations", "flags"] as const;

const isTextOrNull = (value: unknown): value is string | null =>
  value === null || typeof value === "string";
const isCounts = (value: unknown): value is RehearsalCounts =>
  isRecord(value) && COUNT_KEYS.every((key) => typeof value[key] === "number");

const FIELD_CHECKS: Readonly<Record<keyof RehearsalView, (field: unknown) => boolean>> = {
  code: isTextOrNull,
  open: (field) => typeof field === "boolean",
  cap: (field) => typeof field === "number",
  now: isCounts,
  firstPlayAt: isTextOrNull,
  erasedAt: isTextOrNull,
  erased: (field) => field === null || isCounts(field),
  wipedAtGoLive: isTextOrNull,
};

/** Checks the API's answer, so a changed API shows the error state instead of a broken card. */
export function readRehearsal(value: unknown): RehearsalView | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const checks = Object.entries(FIELD_CHECKS);
  return checks.every(([key, valid]) => valid(value[key])) ? (value as RehearsalView) : undefined;
}

/** True when rehearsal wrote anything the go-live wipe will erase: the card then warns. */
export const holdsData = (counts: RehearsalCounts): boolean =>
  COUNT_KEYS.some((key) => counts[key] !== 0);

export type RehearsalAction = "rotate" | "erase";

/** Where a confirmed action goes: Change code posts to `code`, Erase rehearsal to `erase`. */
export const rehearsalActionPath = (base: string, what: RehearsalAction): string =>
  `${base}/${what === "rotate" ? "code" : "erase"}`;
