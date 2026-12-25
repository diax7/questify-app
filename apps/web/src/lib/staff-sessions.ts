import { deviceName, type Language } from "@questify/shared";
import { isRecord } from "#src/lib/is-record.ts";
import type { IconName } from "#src/ui/Icon.tsx";

/** A browser that is signed in to the account; `current` is the one this page is open in. */
export type StaffSession = Readonly<{
  id: string;
  createdAt: string;
  lastSeenAt: string;
  userAgent: string | null;
  current: boolean;
}>;

function readSession(row: unknown): StaffSession | undefined {
  if (!isRecord(row)) {
    return undefined;
  }
  const { id, createdAt, lastSeenAt, userAgent, current } = row;
  return typeof id === "string" &&
    typeof createdAt === "string" &&
    typeof lastSeenAt === "string" &&
    typeof current === "boolean"
    ? {
        id,
        createdAt,
        lastSeenAt,
        userAgent: typeof userAgent === "string" ? userAgent : null,
        current,
      }
    : undefined;
}

/** The sessions of `GET /v1/staff/sessions`: this one first, then the one used last; undefined for anything else. */
export function readStaffSessions(body: unknown): readonly StaffSession[] | undefined {
  const rows = isRecord(body) ? body["sessions"] : undefined;
  return Array.isArray(rows)
    ? rows
        .flatMap((row: unknown) => readSession(row) ?? [])
        .toSorted(
          (a, b) =>
            Number(b.current) - Number(a.current) || b.lastSeenAt.localeCompare(a.lastSeenAt),
        )
    : undefined;
}

/** A phone or a larger screen, as far as the browser says. */
export const deviceIcon = (userAgent: string | null): IconName =>
  /\b(?:iPhone|iPod|Android)\b/.test(userAgent ?? "") ? "phone" : "screen";

/**
 * A device's name where it stands alone, as in a row or a title. A mark nobody sees keeps the Arabic one in the order it
 * is read, browser first: without it the Latin name at its start turns the whole of it around.
 */
export const deviceIn = (userAgent: string | null, language: Language): string =>
  `${language === "ar" ? "\u200F" : ""}${deviceName(userAgent, language)}`;
