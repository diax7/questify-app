import { useBusy, useDigits } from "#src/auth/use-sign-in.ts";
import { useSecondsUntil } from "#src/auth/use-seconds-until.ts";

/** A code that is on its way to the player: what it answers, and when another one may be asked for. */
export type SentCode = Readonly<{ challengeToken: string; resendAt: number }>;

/**
 * The digits of a code that proves the account is yours (FR-125, FR-126, FR-140), as at sign-in: they go out by
 * themselves, a code that was not right stays to be typed over, and a new code starts empty. `verify` sends them and says
 * whether they were wrong. `sent` is null while there is no code.
 */
export function useCode({
  sent,
  tried,
  verify,
  resend,
}: Readonly<{
  sent: SentCode | null;
  /** Something came back for this code already. */
  tried: boolean;
  verify: (code: string, challengeToken: string) => Promise<boolean>;
  resend: () => Promise<void>;
}>) {
  const check = useBusy();
  const again = useBusy();
  const { take, heard, clear: _clear, ...boxes } = useDigits(sent?.challengeToken, tried);
  const resendIn = useSecondsUntil(sent?.resendAt ?? null);
  const send = (code: string) =>
    check.run(async () => {
      if (sent === null) return;
      heard((await verify(code, sent.challengeToken)) ? code : undefined);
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
    resend: () => void again.run(() => resend().then(() => heard())),
  };
}

export type Code = ReturnType<typeof useCode>;
