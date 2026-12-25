import { toWesternDigits } from "@questify/shared";
import type { DeviceKind } from "#src/lib/device.ts";
import { isRecord } from "#src/lib/is-record.ts";
import type { Bilingual, CategoryView } from "#src/lib/quests.ts";
import { errorCodeOf } from "#src/lib/sign-in-errors.ts";

/** A device on the Devices page (`GET …/devices`, T-309): never a secret or a code. */
export type DeviceLine = Readonly<{
  id: string;
  kind: DeviceKind;
  label: string;
  /** The quest it stands for; null for a big screen, which shows the whole event. */
  questId: string | null;
  quest: Bilingual | null;
  client: string;
  pairedBy: Readonly<{ type: "operator" | "staff"; name: string | null }> | null;
  pairedAt: string;
  lastSeenAt: string;
  activated: boolean;
  status: "active" | "revoked" | "ended";
  paused: boolean;
  /** A kiosk's scans in the last 24 hours (T-309b); null for a station or big screen. */
  scans: number | null;
}>;

/** What the line shows as its state: revoked, ended, paused, waiting for activation, or active. */
export type DeviceStatus = "active" | "waiting" | "paused" | "ended" | "revoked";

const KINDS: ReadonlySet<unknown> = new Set(["station", "kiosk", "screen"]);
const STATUSES: ReadonlySet<unknown> = new Set(["active", "revoked", "ended"]);

const textOf = (value: unknown): Bilingual | null =>
  isRecord(value)
    ? {
        ar: typeof value["ar"] === "string" ? value["ar"] : null,
        en: typeof value["en"] === "string" ? value["en"] : null,
      }
    : null;

const pairedByOf = (value: unknown): DeviceLine["pairedBy"] =>
  isRecord(value)
    ? {
        type: value["type"] === "operator" ? "operator" : "staff",
        name: typeof value["name"] === "string" ? value["name"] : null,
      }
    : null;

const hasLineIdentity = (value: Record<string, unknown>): boolean =>
  typeof value["id"] === "string" && KINDS.has(value["kind"]) && STATUSES.has(value["status"]);

const hasLineTimes = (value: Record<string, unknown>): boolean =>
  typeof value["pairedAt"] === "string" && typeof value["lastSeenAt"] === "string";

function lineOf(value: unknown): DeviceLine | undefined {
  if (!isRecord(value) || !hasLineIdentity(value) || !hasLineTimes(value)) {
    return undefined;
  }
  return {
    id: value["id"] as string,
    kind: value["kind"] as DeviceKind,
    label: typeof value["label"] === "string" ? value["label"] : "",
    questId: typeof value["questId"] === "string" ? value["questId"] : null,
    quest: textOf(value["quest"]),
    client: typeof value["client"] === "string" ? value["client"] : "",
    pairedBy: pairedByOf(value["pairedBy"]),
    pairedAt: value["pairedAt"] as string,
    lastSeenAt: value["lastSeenAt"] as string,
    activated: value["activated"] === true,
    status: value["status"] as DeviceLine["status"],
    paused: value["paused"] === true,
    scans: typeof value["scans"] === "number" ? value["scans"] : null,
  };
}

/** The devices in the list's answer, or undefined when it is not that shape. */
export function devicesOf(body: unknown): readonly DeviceLine[] | undefined {
  const list = isRecord(body) ? body["devices"] : undefined;
  if (!Array.isArray(list)) {
    return undefined;
  }
  const lines = list.map(lineOf);
  return lines.every((line) => line !== undefined) ? lines : undefined;
}

/** A line's state as the page names it. */
export function statusOf(line: DeviceLine): DeviceStatus {
  if (line.status !== "active") {
    return line.status;
  }
  if (!line.activated) {
    return "waiting";
  }
  return line.paused ? "paused" : "active";
}

/** A device says that it is there every minute. After this long without a word somebody has to look at it. */
const SILENT_MS = 5 * 60_000;

/** Whether a paired device has been silent for too long at `now`. */
export const isSilent = (
  { status, lastSeenAt }: Pick<DeviceLine, "status" | "lastSeenAt">,
  now: number,
): boolean => status === "active" && now - Date.parse(lastSeenAt) >= SILENT_MS;

/** What a screen said it is, by the code that stands on it, before it is paired. */
export type DevicePreview = Readonly<{ code: string; kind: DeviceKind; client: string }>;

/** The answer of `POST …/devices/preview` to `code`, or undefined when it is not that shape. */
export function previewOf(body: unknown, code: string): DevicePreview | undefined {
  if (!isRecord(body) || !KINDS.has(body["kind"])) {
    return undefined;
  }
  const client = typeof body["client"] === "string" ? body["client"] : "";
  return { code, kind: body["kind"] as DeviceKind, client };
}

/** The most characters of a device's name the API takes. */
export const DEVICE_NAME_MAX = 40;

/** A pairing code as the server knows it, however it was typed: small letters, spaces, a dash, Arabic digits. */
export const pairingCode = (typed: string): string =>
  toWesternDigits(typed)
    .replace(/[\s\p{Dash_Punctuation}]/gu, "")
    .toUpperCase();

/** Whether it is whole: the screen shows eight letters and digits, "ABCD-EFGH". */
export const isWholeCode = (code: string): boolean => /^[A-Z0-9]{8}$/.test(code);

/** Whether the server refused the code itself: it was typed wrong, has run out or stands on another screen by now. */
export const refusedCode = (body: unknown): boolean =>
  ["unknown_code", "wrong_kind"].includes(errorCodeOf(body) ?? "");

/** A quest a station or kiosk may be paired for. */
export type DeviceQuest = Readonly<{ id: string; title: Bilingual }>;

/** How a quest says that it is scanned on such a device (T-309b); a big screen shows the whole event. */
const METHOD = { station: "screen_qr", kiosk: "kiosk", screen: null } as const;

/** Whether a device of `kind` is paired for one quest. */
export const takesQuest = (kind: DeviceKind): boolean => METHOD[kind] !== null;

/** The scan quests a device of `kind` can be paired for: those with its way of scanning on. */
export function questsFor(
  kind: DeviceKind,
  categories: readonly CategoryView[],
): readonly DeviceQuest[] {
  const method = METHOD[kind];
  return method === null
    ? []
    : categories.flatMap(({ quests }) =>
        quests
          .filter((quest) => quest.type === "scan_qr" && quest.verification.includes(method))
          .map(({ id, title }) => ({ id, title })),
      );
}
