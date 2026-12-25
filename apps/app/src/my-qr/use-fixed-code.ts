import { MESSAGES, type LocalizedText } from "@questify/shared";
import { useCallback, useRef, useState } from "react";
import { api } from "#src/api/app-session.ts";
import { useFresh } from "#src/api/use-fresh.ts";
import { randomUuid } from "#src/api/uuid.ts";
import { fetchMyQr, resetMyQr } from "#src/operator/operator-api.ts";
import { playerOfCode } from "#src/operator/station.ts";
import { myQrStore as store } from "#src/platform/my-qr-store.ts";

/** The code this phone keeps, unless it is another account's: that one never shows, even if dropping it at sign-out failed. */
async function kept(me: string | undefined): Promise<string | null> {
  const stored = await store.read();
  return stored !== null && (me === undefined || playerOfCode(stored) === me) ? stored : null;
}

/**
 * The player's fixed code (FR-306, ADR-137): what the phone keeps at once, so it is there without a connection, and then
 * what the server says. `code` is undefined while neither has answered and null when there is none to show.
 */
export function useFixedCode(me: string | undefined) {
  const [code, setCode] = useState<string | null | undefined>(undefined);
  const read = useCallback(async () => {
    const cached = await kept(me);
    if (cached !== null) setCode(cached);
    const answer = await fetchMyQr(api.session);
    if (answer.kind === "code") {
      setCode(answer.token);
      await store.write(answer.token);
    } else if (cached === null) setCode(null);
  }, [me]);
  const again = useFresh(read);
  const taken = useCallback(async (token: string) => {
    setCode(token);
    await store.write(token);
  }, []);
  return { code, again, taken };
}

/** Changes the code: null when it is new, or what went wrong. A lost answer is asked for again with the same key. */
export function useReset(taken: (token: string) => Promise<void>) {
  const key = useRef<string | null>(null);
  const [busy, setBusy] = useState(false);
  const reset = async (): Promise<LocalizedText | null> => {
    key.current ??= randomUuid();
    setBusy(true);
    const answer = await resetMyQr(api.session, key.current);
    setBusy(false);
    if (answer.kind !== "code")
      return (answer.kind === "refused" ? answer.message : null) ?? MESSAGES["signIn.offline"];
    key.current = null;
    await taken(answer.token);
    return null;
  };
  return { busy, reset };
}
