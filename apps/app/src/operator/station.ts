import type { MessageKey } from "@questify/shared";
import { fullNameOf } from "#src/event/full-name.ts";
import { decodeBase64Url } from "#src/event/scan.ts";

const TOKEN = /^[A-Za-z0-9_-]{50}$/;

/**
 * The operator invite token in a scanned or opened link (T-204): the dashboard's `https://{host}/{ar|en}/op#{token}`
 * (a personal QR or an invite email) or the web page's app link `questify://operator-invite/{token}`. Null for
 * anything else. The host is not checked: the server's signature decides, and a forged token only gets "not valid".
 */
export function inviteTokenOf(text: string): string | null {
  const trimmed = text.trim();
  const web = /^https:\/\/[A-Za-z0-9.-]+\/(?:ar|en)\/op#([^#\s]+)$/.exec(trimmed)?.[1];
  const app = /^questify:\/\/operator-invite\/([^/?#\s]+)$/.exec(trimmed)?.[1];
  const token = web ?? app;
  return token !== undefined && TOKEN.test(token) ? token : null;
}

/**
 * The operator invite a signed-out person opened before signing in (FR-903), carried to sign-in as a route param and
 * opened again when sign-in ends; anything that is not a token's shape is dropped.
 */
export function pendingInviteOf(params: Readonly<Record<string, unknown>>): string | undefined {
  const invite = params["invite"];
  return typeof invite === "string" && TOKEN.test(invite) ? invite : undefined;
}

/** Between which moments a scan counts at a station; null for a time that is not set, or not told by an older server. */
export type Hours = Readonly<{ opensAt: string | null; closesAt: string | null }>;

/** What a station's hours say now: from when a scan counts, until when, or that it is over. Nothing when it is always open. */
export function hoursNow(
  { opensAt, closesAt }: Hours,
  now: number,
):
  | Readonly<{ key: "crew.from" | "town.until"; at: string }>
  | Readonly<{ key: "town.ended" }>
  | null {
  if (closesAt !== null && Date.parse(closesAt) <= now) return { key: "town.ended" };
  if (opensAt !== null && Date.parse(opensAt) > now) return { key: "crew.from", at: opensAt };
  return closesAt === null ? null : { key: "town.until", at: closesAt };
}

/** A My QR is its bare token (ADR-137): the station sends anything that has its shape and lets the server judge. */
export function isPlayerCode(text: string): boolean {
  return TOKEN.test(text.trim());
}

/** Why the station shows red (API.md, `POST /v1/operator/scan`; `going_live` from a practice scan only). */
const RED_REASONS = [
  "invalid_code",
  "old_code",
  "not_in_event",
  "enrollment_inactive",
  "quest_not_open",
  "quest_not_found",
  "ability_off",
  "outside_station",
  "self_scan",
  "operator_not_playing",
  "wrong_method",
  "going_live",
] as const;
type RedReason = (typeof RED_REASONS)[number];

/** Who the station scanned; `fullName` is set while the event shows full names to its staff (FR-1842). */
export type ScannedPlayer = Readonly<{ username: string; avatar: string; fullName: string | null }>;

/** What the full-screen result shows (FR-924): its colour, its words and who was scanned. */
export type StationResult =
  /** `bonusPoints`: a practice scan would also earn the first-N bonus (T-313); null otherwise. */
  | Readonly<{
      color: "green";
      points: number;
      player: ScannedPlayer | null;
      bonusPoints: number | null;
    }>
  | Readonly<{ color: "orange"; player: ScannedPlayer | null }>
  | Readonly<{ color: "red"; reason: MessageKey; player: ScannedPlayer | null }>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const playerOf = (value: unknown): ScannedPlayer | null =>
  isRecord(value) && typeof value["username"] === "string" && typeof value["avatar"] === "string"
    ? {
        username: value["username"],
        avatar: value["avatar"],
        fullName: fullNameOf(value["fullName"]),
      }
    : null;

const camel = (value: string) =>
  value.replace(/_([a-z])/g, (_match, letter: string) => letter.toUpperCase());

/** A completed scan. A replay after a removal pays 0: the orange "already completed" card, not a green success. */
function completedResult(
  body: Record<string, unknown>,
  player: ScannedPlayer | null,
): StationResult | undefined {
  if (body["replayed"] === true && body["points"] === 0) {
    return { color: "orange", player };
  }
  return typeof body["points"] === "number"
    ? {
        color: "green",
        points: body["points"],
        player,
        bonusPoints: typeof body["bonusPoints"] === "number" ? body["bonusPoints"] : null,
      }
    : undefined;
}

/** The scan's answer as the station shows it; undefined for a body this app cannot read. */
export function stationResult(body: unknown): StationResult | undefined {
  if (!isRecord(body)) {
    return undefined;
  }
  const player = playerOf(body["player"]);
  switch (body["result"]) {
    case "completed":
      return completedResult(body, player);
    case "already_completed":
      return { color: "orange", player };
    case "refused": {
      // A reason a newer server adds is still red, in the general words.
      const reason = RED_REASONS.includes(body["reason"] as RedReason)
        ? (body["reason"] as RedReason)
        : "invalid_code";
      return { color: "red", reason: `operator.red.${camel(reason)}` as MessageKey, player };
    }
    default:
      return undefined;
  }
}

/** The player a My QR names (format 0x02, ADR-137), read on the phone only to match a cached code to its account. */
export function playerOfCode(token: string): string | null {
  const bytes = TOKEN.test(token) ? decodeBase64Url(token) : null;
  if (bytes === null || bytes.length !== 37 || bytes[0] !== 0x02) {
    return null;
  }
  const hex = Array.from(bytes.subarray(1, 17), (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
