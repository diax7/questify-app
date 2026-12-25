import { androidFile, linkFile } from "#src/app/.well-known/app-links.ts";

/** Read on each request, not when the site is built: the value is set on the running server. */
export const dynamic = "force-dynamic";

export const GET = (): Response => linkFile(androidFile(process.env["ANDROID_CERT_SHA256"]));
