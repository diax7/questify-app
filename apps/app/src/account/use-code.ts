import { goesByItself } from "#src/auth/code-entry.ts";
import { useBusy, useDigits } from "#src/auth/use-sign-in.ts";
import { useSecondsUntil } from "#src/auth/use-seconds-until.ts";

/** A code that is on its way to the player: what it answers, and when another one may be asked for. */
export type SentCode = Readonly<{ challengeToken: string; resendAt: number }>;

/**
 * The digits of a code that proves the account is yours (FR-125, FR-126, FR-140), as at sign-in: they go out by
 * themselves once, a code that was not right stays to be typed over, and a new code starts empty. `verify` sends them and
 * says whether they were wrong. `sent` is null while there is no code.
 */
export function useCode({
  sent,
  tried,
  verify,
  resend,
}: Readonly<{
  sent: SentCode | null;
  /** Something came back for this code already: from then on the person says when it goes. */
  tried: boolean;
  verify: (code: string, challengeToken: string) => Promise<boolean>;
  resend: () => Promise<void>;
}>) {
  const check = useBusy();
  const again = useBusy();
  const { digits, setDigits, setRefused, stands, read } = useDigits(sent?.challengeToken);
  const resendIn = useSecondsUntil(sent?.resendAt ?? null);
  const send = (code: string) =>
    check.run(async () => {
      if (sent === null) return;
      if (await verify(code, sent.challengeToken)) setRefused(code);
    });
  return {
    digits,
    /** The digits are the ones that were not right. */
    stands,
    type: (text: string) => {
      const next = read(text);
      setDigits(next);
      if (next !== digits && goesByItself(next, tried)) void send(next);
    },
    tried,
    complete: goesByItself(digits, false) && !stands,
    busy: check.busy,
    confirm: () => void send(digits),
    resendIn,
    resending: again.busy,
    resend: () => void again.run(resend),
  };
}

export type Code = ReturnType<typeof useCode>;
