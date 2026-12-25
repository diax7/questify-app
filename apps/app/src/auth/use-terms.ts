import { useEffect, useMemo, useState } from "react";
import { api, keyValueStore } from "#src/api/app-session.ts";
import { NO_TERMS, createTerms, type TermsState } from "#src/auth/terms.ts";
import { consentVersions } from "#src/config/remote.ts";

export type Terms = TermsState &
  Readonly<Pick<ReturnType<typeof createTerms>, "read" | "ready" | "renew">>;

/**
 * The terms for a screen that asks a person to accept them. While `failed` is true the screen shows `TermsAgain` where
 * its button would be, so nobody stands before a button that cannot be pressed.
 */
export function useTerms(): Terms {
  const [state, show] = useState<TermsState>(NO_TERMS);
  const terms = useMemo(
    () => createTerms(() => consentVersions({ client: api.client, store: keyValueStore }), show),
    [],
  );
  useEffect(() => void terms.read(), [terms]);
  return useMemo(() => ({ ...state, ...terms }), [state, terms]);
}
