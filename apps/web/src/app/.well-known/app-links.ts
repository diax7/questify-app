/**
 * The two files that let a phone open the app instead of the browser (FR-103, AS-11): Apple reads
 * `apple-app-site-association`, Android reads `assetlinks.json`. Each names the app and is only published once the
 * owner has set its value on this server; until then it is a 404 and every link opens the website, as before.
 */

/** The app's id in both stores (`apps/app/app.json`). */
export const APP_ID = "app.questify.mobile";

/**
 * The only addresses the app opens: an event's invitation (its rules page included) and the team's own link. `*` stands
 * for anything after it. `/op` has none on purpose: it would also catch `/opt-out`, the "stop" link of every message.
 * Android's half is `intentFilters` in `apps/app/app.json`; the test holds the two together.
 */
export const APP_PATHS = ["/ar/e/*", "/en/e/*", "/ar/op", "/en/op"] as const;

const TEAM_ID = /^[A-Z0-9]{10}$/;
const FINGERPRINT = /^(?:[0-9A-F]{2}:){31}[0-9A-F]{2}$/;

/**
 * Apple's file, or undefined while `APPLE_TEAM_ID` is not set.
 *
 * @throws Error naming the setting and the expected form.
 */
export function appleFile(teamId: string | undefined) {
  if (teamId === undefined || teamId === "") {
    return undefined;
  }
  if (!TEAM_ID.test(teamId)) {
    throw new Error(
      `APPLE_TEAM_ID "${teamId}" must be the 10 letters and digits under Membership details in the Apple developer account.`,
    );
  }
  const components = APP_PATHS.map((path) => ({ "/": path }));
  return { applinks: { details: [{ appIDs: [`${teamId}.${APP_ID}`], components }] } };
}

/**
 * Android's file, or undefined while `ANDROID_CERT_SHA256` is not set. Several fingerprints are separated by commas: the
 * key Google signs the store app with, and the key of test builds.
 *
 * @throws Error naming the setting and the expected form.
 */
export function androidFile(fingerprints: string | undefined) {
  if (fingerprints === undefined || fingerprints === "") {
    return undefined;
  }
  const keys = fingerprints.split(",").map((key) => key.trim().toUpperCase());
  if (!keys.every((key) => FINGERPRINT.test(key))) {
    throw new Error(
      `ANDROID_CERT_SHA256 "${fingerprints}" must be SHA-256 fingerprints as Play Console shows them (32 pairs with colons), separated by commas.`,
    );
  }
  return [
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: APP_ID,
        sha256_cert_fingerprints: keys,
      },
    },
  ];
}

/** The file as both systems want it: JSON, at this address, with no redirect. An hour of cache, so a mistake ends soon. */
export function linkFile(content: object | undefined): Response {
  const headers = { "x-content-type-options": "nosniff" };
  return content === undefined
    ? new Response(null, { status: 404, headers: { ...headers, "cache-control": "no-store" } })
    : Response.json(content, {
        headers: { ...headers, "cache-control": "public, max-age=3600" },
      });
}
