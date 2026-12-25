import { appleFile, linkFile } from "#src/app/.well-known/app-links.ts";

/** Read on each request, not when the site is built: the value is set on the running server. */
export const dynamic = "force-dynamic";

export const GET = (): Response => linkFile(appleFile(process.env["APPLE_TEAM_ID"]));
