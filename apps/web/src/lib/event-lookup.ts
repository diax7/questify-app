import { headers } from "next/headers";
import { cache } from "react";
import { webConfig } from "#src/lib/config.ts";
import { fetchCard, type CardResult } from "#src/lib/event-card.ts";

/**
 * One lookup per request for a page, its title and its share picture's address (a wrong code counts once against the
 * visitor, T-111): keyed by the code and the browser's forwarded chain, two strings, so React's cache matches them.
 */
const lookup = cache((code: string, forwardedFor: string | null): Promise<CardResult> =>
  fetchCard({ apiOrigin: webConfig().apiOrigin, code, forwardedFor }),
);

/** The event behind a code, in any case. */
export const cardFor = async (code: string): Promise<CardResult> =>
  lookup(code.toUpperCase(), (await headers()).get("x-forwarded-for"));
