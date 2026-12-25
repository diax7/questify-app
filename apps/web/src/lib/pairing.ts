import {
  deviceAnswerOf,
  pollDelayMs,
  type DeviceAnswer,
  type DeviceKind,
  type PairedView,
} from "#src/lib/device.ts";
import type { PostResult } from "#src/lib/post-json.ts";
import { errorCodeOf } from "#src/lib/sign-in-errors.ts";

/** What a device page is doing: getting a code, showing it, waiting its turn, or paired and working. */
export type Phase =
  | Readonly<{ kind: "starting" }>
  | Readonly<{ kind: "pending"; code: string; gotAt: number }>
  | Readonly<{ kind: "busy" }>
  | Readonly<{
      kind: "paired";
      view: PairedView;
      /** When the server last answered at all: a page that has heard nothing for a while says so. */
      heardAt: number;
    }>;

/** What to show now, and how long until the page asks again. */
export type Step = Readonly<{ phase: Phase; delayMs: number }>;

export type Ask = Readonly<{
  get: (path: string) => Promise<PostResult>;
  post: (path: string, payload: unknown) => Promise<PostResult>;
  now: () => number;
}>;

/** The server moved on (it activated the device): the next question is asked at once. */
const SOON_MS = 300;

/** A code lives ten minutes (ADR-239), and is renewed a little earlier, so nobody types one that has just ended. */
export const PAIR_CODE_MS = 9.5 * 60_000;

/**
 * Whether a code has been up for its whole life. It goes by how long it has been shown, never by the hour on this
 * device: a TV box with a wrong clock would otherwise renew every code at once, or never.
 */
const spent = (gotAt: number, now: number): boolean => now < gotAt || now - gotAt >= PAIR_CODE_MS;

const STARTING: Phase = { kind: "starting" };

const slowedBy = (result: PostResult): boolean => errorCodeOf(result.body) === "too_many_attempts";

/** A call that gives a page its code: a new pairing, or a new code for the one this browser already has. */
async function askCode(ask: Ask, path: string, payload: unknown, otherwise: Phase): Promise<Step> {
  const result = await ask.post(path, payload);
  const answer = result.ok ? deviceAnswerOf(result.body) : undefined;
  const code = answer?.state === "pending" ? answer.code : null;
  return {
    phase: code === null ? otherwise : { kind: "pending", code, gotAt: ask.now() },
    delayMs: pollDelayMs(slowedBy(result)),
  };
}

const openPairing = (ask: Ask, kind: DeviceKind): Promise<Step> =>
  askCode(ask, "/v1/device/pairing", { kind }, { kind: "busy" });

const renewCode = (ask: Ask): Promise<Step> =>
  askCode(ask, "/v1/device/pairing/renew", {}, STARTING);

/** Paired: the secret this browser held while it waited is replaced before anything of the event is shown. */
async function activate(ask: Ask): Promise<Step> {
  const result = await ask.post("/v1/device/activate", {});
  return { phase: STARTING, delayMs: result.ok ? SOON_MS : pollDelayMs(slowedBy(result)) };
}

/** The server only keeps the code's hash, so a code on the screen stays until its life is over, then it is renewed. */
function settle(ask: Ask, answer: DeviceAnswer, current: Phase): Promise<Step> | Step {
  if (answer.state === "waiting") {
    return activate(ask);
  }
  if (answer.state === "paired") {
    return {
      phase: { kind: "paired", view: answer.view, heardAt: ask.now() },
      delayMs: pollDelayMs(false),
    };
  }
  return current.kind === "pending" && !spent(current.gotAt, ask.now())
    ? { phase: current, delayMs: pollDelayMs(false) }
    : renewCode(ask);
}

/** No usable answer: what is on the screen stays, except a code whose life is over. A refusal is still an answer. */
function hold(current: Phase, slowed: boolean, now: number): Step {
  const delayMs = pollDelayMs(slowed);
  if (current.kind === "pending" && spent(current.gotAt, now)) {
    return { phase: STARTING, delayMs };
  }
  return current.kind === "paired" && slowed
    ? { phase: { ...current, heardAt: now }, delayMs }
    : { phase: current, delayMs };
}

/**
 * One question of a device page (T-309, ADR-239): how things stand with this browser, and a fresh start when it is not,
 * or no longer, paired. It never throws, so a page that loses the network goes on by itself when it is back.
 */
export async function pairingStep(ask: Ask, kind: DeviceKind, current: Phase): Promise<Step> {
  const read = await ask.get("/v1/device");
  if (errorCodeOf(read.body) === "device_unpaired") {
    return openPairing(ask, kind);
  }
  const answer = read.ok ? deviceAnswerOf(read.body) : undefined;
  return answer === undefined
    ? hold(current, slowedBy(read), ask.now())
    : settle(ask, answer, current);
}
