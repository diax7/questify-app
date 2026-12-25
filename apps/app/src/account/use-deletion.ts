import { useReducer } from "react";
import {
  confirmDeletion,
  requestDeletionCode,
  verifyDeletionCode,
  type DeletionDeps,
} from "#src/account/deletion-api.ts";
import { START, deletionStep } from "#src/account/deletion-flow.ts";
import { useCode } from "#src/account/use-code.ts";
import { api } from "#src/api/app-session.ts";
import { usePlayer } from "#src/auth/player.tsx";
import type { Channel } from "#src/auth/sign-in-flow.ts";
import { useBusy } from "#src/auth/use-sign-in.ts";
import { useI18n } from "#src/i18n/provider.tsx";

const deps: DeletionDeps = { session: api.session, now: Date.now };

/** The end of an account, step by step (`deletion-flow.ts`), with its calls. Each of them goes out once. */
export function useDeletion() {
  const { language } = useI18n();
  const { signOut } = usePlayer();
  const [state, dispatch] = useReducer(deletionStep, START);
  const { busy, run } = useBusy();
  const ask = async (channel: Channel) =>
    dispatch(await requestDeletionCode(deps, { channel, lang: language }));
  const sent = state.step === "code" ? state : null;
  const code = useCode({
    sent,
    tried: sent !== null && (sent.problem !== null || sent.attemptsLeft !== null),
    verify: async (digits, challengeToken) => {
      const event = await verifyDeletionCode(deps, { challengeToken, code: digits });
      dispatch(event);
      return event.type === "wrong_code";
    },
    resend: async () => (sent === null ? undefined : ask(sent.channel)),
  });
  const erase = () =>
    run(async () => {
      if (state.step !== "confirm") return;
      const { deletionToken, forfeit } = state;
      const event = await confirmDeletion(deps, { deletionToken, forfeit });
      dispatch(event);
      // The account is gone: this phone forgets the session without asking the server.
      if (event.type === "erased") await signOut(true);
    });
  return {
    state,
    code,
    busy,
    sendCode: (channel: Channel) => void run(() => ask(channel)),
    back: () => dispatch({ type: "back" }),
    giveUp: (forfeit: boolean) => dispatch({ type: "forfeit", forfeit }),
    erase: () => void erase(),
  };
}

export type Deletion = ReturnType<typeof useDeletion>;
