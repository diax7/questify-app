import { useEffect, useReducer, useState } from "react";
import {
  requestContactCode,
  verifyContactCode,
  type ContactDeps,
} from "#src/account/contact-api.ts";
import { contactStep, startContact } from "#src/account/contact-flow.ts";
import { useCode } from "#src/account/use-code.ts";
import { api } from "#src/api/app-session.ts";
import { keepKey } from "#src/api/kept-key.ts";
import { randomUuid } from "#src/api/uuid.ts";
import { usePlayer } from "#src/auth/player.tsx";
import type { Channel } from "#src/auth/sign-in-flow.ts";
import { useBusy } from "#src/auth/use-sign-in.ts";
import { useI18n } from "#src/i18n/provider.tsx";

const deps: ContactDeps = { session: api.session, now: Date.now, keys: keepKey(randomUuid) };

/** A new phone or email for the account, step by step (`contact-flow.ts`), with its calls. */
export function useContact(channel: Channel) {
  const { language } = useI18n();
  const { reload } = usePlayer();
  const [state, dispatch] = useReducer(contactStep, channel, startContact);
  // Kept here, so that a person who comes back from the code finds the value to correct and not an empty field.
  const [value, setValue] = useState("");
  const { busy, run } = useBusy();
  const ask = async (to: string) =>
    dispatch(await requestContactCode(deps, { channel: state.channel, value: to, lang: language }));
  const sent = state.step === "code" ? state : null;
  const code = useCode({
    sent,
    tried: sent !== null && (sent.problem !== null || sent.attemptsLeft !== null),
    verify: async (digits, challengeToken) => {
      const event = await verifyContactCode(deps, { challengeToken, code: digits, lang: language });
      dispatch(event);
      return event.type === "wrong_code";
    },
    resend: async () => (sent === null ? undefined : ask(sent.contact)),
  });
  const done = state.step === "done";
  useEffect(() => {
    if (done) void reload();
  }, [done, reload]);
  // An answer that was lost may have changed the account all the same: it is read again when the page goes.
  useEffect(() => () => void reload(), [reload]);
  return {
    state,
    value,
    setValue,
    busy,
    code,
    send: () => void run(() => ask(value.trim())),
    back: () => dispatch({ type: "start_again", problem: null }),
  };
}

export type Contact = ReturnType<typeof useContact>;
