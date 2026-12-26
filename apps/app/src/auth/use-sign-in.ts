import { AVATARS, MESSAGES, type Avatar, type Language } from "@questify/shared";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { Platform } from "react-native";
import { deviceLabelOf } from "#src/account/device-label.ts";
import { api } from "#src/api/app-session.ts";
import { codeDigits, isWholeCode, looksLikeEmail, typedOver } from "#src/auth/code-entry.ts";
import {
  requestCode,
  resendCode,
  signUp,
  verifyCode,
  westernDigits,
  type SignInDeps,
} from "#src/auth/sign-in-api.ts";
import {
  goesOnWith,
  orKept,
  signInStep,
  startSignIn,
  type Channel,
  type SignInEvent,
  type SignInState,
} from "#src/auth/sign-in-flow.ts";
import { NAME_WORDS, createNamed, suggestName } from "#src/auth/suggest-name.ts";
import { useSecondsUntil } from "#src/auth/use-seconds-until.ts";
import { useTerms, type Terms } from "#src/auth/use-terms.ts";
import { loadExpoDevice } from "#src/help/device.ts";
import { useI18n } from "#src/i18n/provider.tsx";

const deps: SignInDeps = {
  client: api.client,
  session: api.session,
  now: () => Date.now(),
  device: () => deviceLabelOf(Platform.OS, loadExpoDevice),
};

export type SignIn = Readonly<{
  state: SignInState;
  dispatch: (event: SignInEvent) => void;
  terms: Terms;
}>;

/** Where the sign-in stands and the terms it needs. What a person types lives in the steps below, never in a route. */
export function useSignIn(): SignIn {
  const terms = useTerms();
  const { renew } = terms;
  const [state, send] = useReducer(signInStep, undefined, startSignIn);
  const dispatch = useCallback(
    (event: SignInEvent) => {
      if (event.type === "versions_changed") renew(event.versions);
      send(event);
    },
    [renew],
  );
  return { state, dispatch, terms };
}

/** A step that saves the sign-in may fail at the phone's secure store: a problem to show, not a sign-in. */
const orNotKept = (work: Promise<SignInEvent>): Promise<SignInEvent> =>
  work.catch(() => ({ type: "refused", problem: MESSAGES["signIn.saveFailed"] }));

/** One call at a time, and whether it is still on its way. */
export function useBusy() {
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const run = useCallback(async (work: () => Promise<void>) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try {
      await work();
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, []);
  return { busy, run };
}

/** The first step: the number or the email, each kept while the person changes between them or comes back. */
export function useContactEntry({ state, dispatch, terms }: SignIn, language: Language) {
  const [typed, setTyped] = useState<Readonly<Record<Channel, string>>>({ phone: "", email: "" });
  // The wait the server asked for belongs to the contact it was asked with: another one may go at once.
  const [asked, setAsked] = useState("");
  const { busy, run } = useBusy();
  const step = state.step === "contact" ? state : undefined;
  const channel = step?.channel ?? "phone";
  const value = typed[channel].trim();
  const waits = useSecondsUntil(asked === value ? (step?.waitUntil ?? null) : null);
  const complete = channel === "email" ? looksLikeEmail(value) : value !== "";

  const send = () =>
    run(async () => {
      // Terms that could not be read are not on the page: nobody accepts them there.
      if (step === undefined || !complete || waits > 0 || terms.failed) return;
      const { earlier } = step;
      const to = { channel, contact: value };
      if (goesOnWith(earlier, to, deps.now())) {
        dispatch({ type: "code_kept" });
        return;
      }
      // Without the versions in force nothing is accepted, and so no code is asked for (T-110).
      const versions = await terms.ready();
      if (versions === undefined) return;
      setAsked(value);
      const previous = earlier === undefined ? {} : { previous: earlier.challengeToken };
      const input = { channel, value, lang: language, versions, ...previous };
      const answer = await requestCode(deps, input);
      dispatch(orKept(answer, earlier, to, deps.now()));
    });

  return {
    channel,
    value: typed[channel],
    type: (text: string) => setTyped((all) => ({ ...all, [channel]: text })),
    change: () =>
      dispatch({ type: "channel_chosen", channel: channel === "phone" ? "email" : "phone" }),
    waits,
    complete,
    busy,
    send: () => void send(),
  };
}

/** What the second step needs of the code that was sent; nothing while another step is on. */
function codeOf(state: SignInState) {
  if (state.step !== "code")
    return { token: undefined, resendAt: null, emailOfferAt: null, tried: false };
  const { challengeToken, resendAt, emailOfferAt, problem, attemptsLeft } = state;
  const tried = problem !== null || attemptsLeft !== null;
  return { token: challengeToken, resendAt, emailOfferAt, tried };
}

/**
 * The digits in the boxes, and the ones the server did not take: they stay to be typed over, and are not sent again.
 * What was said about a try belongs to the digits it was made with, so it is `over` with the first new one.
 */
export function useDigits(token: string | undefined, tried: boolean) {
  const [digits, setDigits] = useState("");
  const [refused, setRefused] = useState("");
  const [over, setOver] = useState(false);
  const clear = useCallback(() => {
    setDigits("");
    setRefused("");
    setOver(false);
  }, []);
  useEffect(clear, [token, clear]);
  const stands = digits !== "" && digits === refused;
  const complete = isWholeCode(digits) && !stands;
  return {
    digits,
    /** The digits are the ones that were not right: the next one a person types takes their place. */
    stands,
    over,
    complete,
    /** No answer came for these digits, so only the person can send them once more. */
    lost: tried && complete && !over,
    clear,
    /** Takes what was typed, and gives back the code that goes out with it. */
    take: (text: string): string | undefined => {
      const next = stands ? typedOver(refused, text) : codeDigits(text);
      if (next === digits) return undefined;
      setDigits(next);
      setOver(next !== refused);
      return isWholeCode(next) && next !== refused ? next : undefined;
    },
    /** Something came back; `wrong` is the code that was not right. */
    heard: (wrong?: string) => {
      setOver(false);
      if (wrong !== undefined) setRefused(wrong);
    },
  };
}

/** The second step: six digits that go out by themselves. */
export function useCodeEntry({ state, dispatch }: SignIn, language: Language) {
  const check = useBusy();
  const again = useBusy();
  const { token, resendAt, emailOfferAt, tried } = codeOf(state);
  const { take, heard, clear, ...boxes } = useDigits(token, tried);
  const resendIn = useSecondsUntil(resendAt);
  const emailIn = useSecondsUntil(emailOfferAt);

  const send = (code: string) =>
    check.run(async () => {
      if (token === undefined) return;
      const event = await orNotKept(verifyCode(deps, { challengeToken: token, code }));
      heard(event.type === "wrong_code" ? code : undefined);
      dispatch(event);
    });
  const resend = () =>
    again.run(async () => {
      if (token === undefined) return;
      const event = await resendCode(deps, { challengeToken: token, lang: language });
      // The new code starts in empty boxes and goes out by itself again.
      if (event.type === "resent") clear();
      else heard();
      dispatch(event);
    });

  return {
    ...boxes,
    type: (text: string) => {
      const whole = take(text);
      if (whole !== undefined) void send(whole);
    },
    busy: check.busy,
    confirm: () => void send(boxes.digits),
    resendIn,
    resending: again.busy,
    resend: () => void resend(),
    emailOffered: emailOfferAt !== null && emailIn === 0,
  };
}

const anyAvatar = (): Avatar => AVATARS[Math.floor(Math.random() * AVATARS.length)] ?? AVATARS[0];

/** The last step of a new player: a character, a name that is already there, and the year of birth. */
export function usePlayerEntry({ state, dispatch }: SignIn) {
  const { t } = useI18n();
  const [avatar, setAvatar] = useState(anyAvatar);
  const word = t(NAME_WORDS[avatar]);
  const [name, setName] = useState(() => suggestName(word));
  /** The person wrote the name: another character leaves it alone. */
  const [own, setOwn] = useState(false);
  const [year, setYear] = useState("");
  const { busy, run } = useBusy();
  const token = state.step === "profile" ? state.signupToken : undefined;
  const typedYear = westernDigits(year);

  const create = () =>
    run(async () => {
      if (token === undefined) return;
      const made = await createNamed({
        name: name.trim(),
        own,
        word,
        create: (username) =>
          orNotKept(
            signUp(deps, { signupToken: token, username, birthYear: Number(typedYear), avatar }),
          ),
      });
      setName(made.name);
      if (made.event.type === "refused" && made.event.nameTaken === true) setOwn(false);
      dispatch(made.event);
    });

  return {
    avatar,
    choose: (next: Avatar) => {
      setAvatar(next);
      if (!own && next !== avatar) setName(suggestName(t(NAME_WORDS[next])));
    },
    name,
    type: (text: string) => {
      setName(text);
      setOwn(text.trim() !== "");
    },
    another: () => {
      setOwn(false);
      setName(suggestName(word));
    },
    year,
    typeYear: setYear,
    complete: name.trim() !== "" && /^[0-9]{4}$/u.test(typedYear),
    busy,
    create: () => void create(),
  };
}

export type ContactEntry = ReturnType<typeof useContactEntry>;
export type CodeEntry = ReturnType<typeof useCodeEntry>;
export type PlayerEntry = ReturnType<typeof usePlayerEntry>;
