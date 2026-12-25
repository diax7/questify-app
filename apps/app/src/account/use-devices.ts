import { useCallback, useReducer, useRef } from "react";
import {
  endDevices,
  loadDevices,
  requestReauthCode,
  verifyReauthCode,
  type DevicesDeps,
} from "#src/account/devices-api.ts";
import {
  devicesStep,
  startDevices,
  type Device,
  type DevicesState,
  type Target,
} from "#src/account/devices-flow.ts";
import { useCode } from "#src/account/use-code.ts";
import { api } from "#src/api/app-session.ts";
import { useFresh, usePull } from "#src/api/use-fresh.ts";
import { keepKey } from "#src/api/kept-key.ts";
import { randomUuid } from "#src/api/uuid.ts";
import type { Channel } from "#src/auth/sign-in-flow.ts";
import { useBusy } from "#src/auth/use-sign-in.ts";
import { useI18n } from "#src/i18n/provider.tsx";

const deps: DevicesDeps = {
  session: api.session,
  now: Date.now,
  keys: keepKey(randomUuid),
  newKey: randomUuid,
};

/** A person decides something there: a new list would take the question away from them. */
const decides = ({ step }: DevicesState): boolean => step === "confirm" || step === "reauth";

/** The last list there was, for the moment in which it is read again. */
function useLastList(state: DevicesState): readonly Device[] | null {
  const last = useRef<readonly Device[] | null>(null);
  if ("devices" in state) last.current = state.devices;
  return last.current;
}

/** The signed-in devices (FR-140), step by step (`devices-flow.ts`), with their calls. */
export function useDevices() {
  const { language } = useI18n();
  const [state, dispatch] = useReducer(devicesStep, startDevices);
  const { busy, run } = useBusy();
  const now = useRef(state);
  now.current = state;
  // Also when a person comes back from reading the code in another app: then nothing is read.
  const load = useCallback(async () => {
    if (decides(now.current)) return;
    const event = await loadDevices(deps);
    if (!decides(now.current)) dispatch(event);
  }, []);
  const again = useFresh(load);

  /** Signs the chosen ones out and reads what is left. A sign-in that is not fresh asks for a code first. */
  const end = async (target: Target) => {
    const event = await endDevices(deps, target);
    dispatch(event);
    if (event.type === "ended" || event.type === "gone") dispatch(await loadDevices(deps));
  };
  const target = state.step === "confirm" || state.step === "reauth" ? state.target : null;
  const reauth = state.step === "reauth" ? state : null;
  const ask = async (channel: Channel) =>
    dispatch(await requestReauthCode(deps, { channel, lang: language }));
  const channel = useRef<Channel>("phone");
  const code = useCode({
    sent: reauth?.sent ?? null,
    tried: reauth !== null && (reauth.problem !== null || reauth.attemptsLeft !== null),
    verify: async (digits, challengeToken) => {
      const event = await verifyReauthCode(deps, { challengeToken, code: digits });
      dispatch(event);
      // Fresh now: the end is tried again at once, as the player asked for it.
      if (event.type === "confirmed" && target !== null) await end(target);
      return event.type === "wrong_code";
    },
    resend: () => ask(channel.current),
  });
  return {
    state,
    devices: useLastList(state),
    busy,
    code,
    again,
    pull: usePull(again),
    choose: (chosen: Target) => dispatch({ type: "ask", target: chosen }),
    cancel: () => dispatch({ type: "cancel" }),
    end: () => void run(async () => (target === null ? undefined : end(target))),
    sendCode: (to: Channel) => {
      channel.current = to;
      void run(() => ask(to));
    },
  };
}

export type Devices = ReturnType<typeof useDevices>;
