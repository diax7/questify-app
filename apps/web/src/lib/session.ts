import type { Language } from "@questify/shared";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { webConfig } from "#src/lib/config.ts";
import { LANGUAGE_HEADER, isLanguage } from "#src/lib/language.ts";
import { PATH_HEADER } from "#src/lib/return-path.ts";
import { SESSION_COOKIE, fetchMe, type MeResult } from "#src/lib/staff-api.ts";

/**
 * Who is signed in for this page request: `/me` must answer, a cookie alone proves nothing. Asked once per request, so
 * a layout and the page inside it share one answer.
 */
export const currentStaff = cache(async (): Promise<MeResult> => {
  const [jar, incoming] = await Promise.all([cookies(), headers()]);
  return fetchMe({
    apiOrigin: webConfig().apiOrigin,
    sessionToken: jar.get(SESSION_COOKIE)?.value,
    forwardedFor: incoming.get("x-forwarded-for"),
  });
});

/** The address of the page this request asks for, for the way back after signing in (`signInPath`). */
export const askedAddress = async (): Promise<string | null> => (await headers()).get(PATH_HEADER);

/** The language of the page this request asks for, for a not-found page: Next hands it no params. */
export async function askedLanguage(): Promise<Language> {
  const asked = (await headers()).get(LANGUAGE_HEADER);
  return isLanguage(asked) ? asked : "en";
}
