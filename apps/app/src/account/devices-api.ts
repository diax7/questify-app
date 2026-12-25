import type { Language } from "@questify/shared";
import type { KeptKey } from "#src/api/kept-key.ts";
import { problemOf } from "#src/api/problem.ts";
import type { Session } from "#src/api/session.ts";
import { CODE_OVER, codeRefusalOf } from "#src/account/attempts-left.ts";
import type { Device, DevicesEvent, Target } from "#src/account/devices-flow.ts";
import type { Channel } from "#src/auth/sign-in-flow.ts";

export type DevicesDeps = Readonly<{
  session: Pick<Session, "request">;
  now: () => number;
  /** A code whose answer was lost goes out again with its key: that it was right is then said, not refused. */
  keys: KeptKey;
  /**
   * For signing out, another key for each press: it is safe to repeat, and an older answer must never stand for a device
   * that signed in since.
   */
  newKey: () => string;
}>;
type Ends = Pick<DevicesDeps, "session" | "newKey">;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const isPlatform = (value: unknown): boolean =>
  value === null || value === "ios" || value === "android" || value === "web";
const isModel = (value: unknown): boolean => value === null || typeof value === "string";
const hasTimes = (value: Record<string, unknown>): boolean =>
  typeof value["signedInAt"] === "string" && typeof value["lastUsedAt"] === "string";

const isDevice = (value: unknown): value is Device =>
  isRecord(value) &&
  typeof value["id"] === "string" &&
  typeof value["current"] === "boolean" &&
  hasTimes(value) &&
  isPlatform(value["platform"]) &&
  isModel(value["model"]);

/** `GET /v1/me/devices`: this phone first, then by last use. */
export async function loadDevices(deps: Pick<DevicesDeps, "session">): Promise<DevicesEvent> {
  const answer = await deps.session.request({ method: "GET", path: "/v1/me/devices" });
  if (answer.kind === "ok" && isRecord(answer.body) && Array.isArray(answer.body["devices"])) {
    return { type: "loaded", devices: answer.body["devices"].filter(isDevice) };
  }
  return { type: "load_failed", problem: problemOf(answer) };
}

/** The other devices of the list, for the offer after a contact change. */
export async function otherDeviceCount(deps: Pick<DevicesDeps, "session">): Promise<number> {
  const loaded = await loadDevices(deps);
  return loaded.type === "loaded" ? loaded.devices.filter((d) => !d.current).length : 0;
}

/** Signs one other device, or all of them, out. 403 `reauth_required` asks for a code first. */
export async function endDevices(deps: Ends, target: Target): Promise<DevicesEvent> {
  const path =
    target.kind === "one"
      ? `/v1/me/devices/${encodeURIComponent(target.id)}/end`
      : "/v1/me/devices/end-others";
  const headers = { "idempotency-key": deps.newKey() };
  const answer = await deps.session.request({ method: "POST", path, headers, body: {} });
  if (answer.kind === "ok") return { type: "ended", target };
  if (answer.kind === "error" && answer.code === "reauth_required")
    return { type: "reauth_required" };
  if (answer.kind === "error" && answer.status === 404) return { type: "gone" };
  return { type: "refused", problem: problemOf(answer) };
}

/** `POST /v1/me/reauth/code`: a code to the account's own phone or email; the answer names it masked. */
export async function requestReauthCode(
  deps: DevicesDeps,
  input: Readonly<{ channel: Channel; lang: Language }>,
): Promise<DevicesEvent> {
  const answer = await deps.session.request({
    method: "POST",
    path: "/v1/me/reauth/code",
    body: input,
  });
  if (
    answer.kind === "ok" &&
    isRecord(answer.body) &&
    typeof answer.body["challengeToken"] === "string" &&
    typeof answer.body["sentTo"] === "string"
  ) {
    return {
      type: "code_sent",
      challengeToken: answer.body["challengeToken"],
      sentTo: answer.body["sentTo"],
      now: deps.now(),
    };
  }
  return { type: "refused", problem: problemOf(answer) };
}

/** `POST /v1/me/reauth/verify`: a right code makes this phone's sign-in fresh for 10 minutes. */
export async function verifyReauthCode(
  deps: DevicesDeps,
  input: Readonly<{ challengeToken: string; code: string }>,
): Promise<DevicesEvent> {
  const answer = await deps.session.request({
    method: "POST",
    path: "/v1/me/reauth/verify",
    headers: { "idempotency-key": deps.keys.of(JSON.stringify(input)) },
    body: input,
  });
  if (answer.kind === "ok") {
    deps.keys.done();
    return { type: "confirmed" };
  }
  const refusal = codeRefusalOf(answer);
  if (refusal === null) return { type: "refused", problem: problemOf(answer) };
  return refusal === "over"
    ? { type: "code_expired", problem: CODE_OVER }
    : { type: "wrong_code", ...refusal };
}
