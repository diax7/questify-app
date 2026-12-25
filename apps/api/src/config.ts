import { createPrivateKey, type KeyObject } from "node:crypto";
import { storeLink, type StoreLinks } from "@questify/shared";
import {
  parseServiceAccountKey,
  readServiceAccount,
  type ServiceAccountKey,
} from "#src/auth/google-token";
import type { RewardCodeSecret, RewardCodeSettings } from "#src/rewards/codes";
import { s3Ignored, storageSettings, type StorageSettings } from "#src/storage/config";

export type AuthConfig = Readonly<{
  /** Key material for code hashes and throttle keys; at least 32 characters. */
  secret: string;
  /** The id the opt-out links signed with `secret` carry (`AUTH_KEY_ID`, 1 to 255, default 1; w2-crypto 4). */
  keyId: number;
  /**
   * The secret before a rotation and its id, while links it signed must still turn marketing off. It derives the opt-out
   * key only; every other key is the current secret's.
   */
  previous: Readonly<{ id: number; secret: string }> | undefined;
  /** The one origin of the dashboard, which proxies /v1. State-changing cookie requests must come from it. */
  dashboardOrigin: string;
  /**
   * The console's own origin (`CONSOLE_ORIGIN`, T-810d, ADR-723), a different host of the same web app. Unset, every
   * staff door behaves as before T-810d. Set, only a platform admin's sign-in from it opens a console session, the only
   * kind `/v1/admin/*` takes (ADR-720).
   */
  consoleOrigin: string | undefined;
  /** The Gmail API sender (ADR-112): a service account acting for a Workspace mailbox, sending from `from`. */
  gmail: Readonly<{ key: ServiceAccountKey; from: string; actAs: string | undefined }>;
  /** The backup email provider. Present only when both its key and its verified From address are set. */
  resend: Readonly<{ apiKey: string; from: string }> | undefined;
  /** A second mailbox, besides the admin's own, that is told about every new admin sign-in. Production always has one. */
  securityAlertEmail: string | undefined;
}>;

export type AppConfig = Readonly<{
  nodeEnv: "development" | "test" | "production";
  host: string;
  port: number;
  /** Lowest app version the server supports; older apps get 426. */
  minAppVersion: string;
  /** The app's own store pages (`APP_STORE_URL`, `PLAY_STORE_URL`), which that 426 names. */
  stores?: StoreLinks;
  /** Git commit of the running build, shown by /healthz. */
  releaseSha: string;
  /** Connection string for the API's own database role (not the owner). */
  databaseUrl: string;
  /** Connections the API may hold at once. Raise it with the database's connection limit, not beyond it. */
  databasePoolSize: number;
  /** How many proxies sit in front of the API; the client address is read that many hops from the right. */
  trustProxyHops: number;
  auth: AuthConfig;
  /**
   * Key material for the codes printed in quest QRs; at least 32 characters. Its own secret, not AUTH_SECRET's: printed
   * codes live a whole event, and rotating it voids every one (RUNBOOK).
   */
  qrSecret: string;
  /**
   * Key material for digital reward codes kept encrypted in the database (T-203, T-810f): the current secret and its
   * key id, and during a rotation the secret being retired, kept only to open and re-seal (RUNBOOK "Rotating
   * REWARD_CODE_SECRET"). Its own secret: losing it makes every code sealed under it unreadable.
   */
  rewardCodes: RewardCodeSettings;
  /**
   * The Msegat account for player sign-in SMS (ADR-103): its user name, API key and activated services sender. Required
   * in production; elsewhere, without it, every SMS is refused and the app offers email.
   */
  msegat: Readonly<{ userName: string; apiKey: string; sender: string }> | undefined;
  /**
   * The registered promotional "...-AD" sender name for Questify invitations (FR-1112, ADR-331 (1), Q-034), used with
   * the Msegat account above. Without it invitation SMS cannot be approved. Never the service sender.
   */
  msegatPromoSender: string | undefined;
  /**
   * The Redis that holds live rankings (ADR-118). Required in production; elsewhere, without it, rankings are read from
   * PostgreSQL (the same order, more database work).
   */
  redisUrl: string | undefined;
  /**
   * The push providers' accounts (ADR-344), each all or none: without one, that platform sends nothing and its messages
   * stay in the in-app center.
   */
  push: PushSettings;
  /**
   * The media database (T-814, ADR-839): MEDIA_DATABASE_URL, MEDIA_ORIGIN and MEDIA_URL_SECRET, all or none. Without it
   * photo quests, ticket photos, organizer images and the photo wall are off.
   */
  storage: StorageSettings | undefined;
  /** A retired `S3_*` variable is still set: the server logs `storage.s3_ignored` once and reads none of them. */
  s3Ignored: boolean;
  /**
   * The device-integrity checks (T-812, ADR-833), each platform all or none: without one, that platform's challenge
   * answers `enabled: false` and nothing is checked or flagged.
   */
  integrity: IntegritySettings;
}>;

/** Play Integrity: the Google Cloud service account allowed to decode tokens, and the Android package it checks. */
export type PlayIntegritySettings = Readonly<{ key: ServiceAccountKey; packageName: string }>;
/** App Attest: `TEAMID.bundle.id`, and whether development keys (a development build) are taken too. */
export type AppAttestConfig = Readonly<{ appId: string; development: boolean }>;
export type IntegritySettings = Readonly<{
  play: PlayIntegritySettings | undefined;
  appAttest: AppAttestConfig | undefined;
}>;

/** The APNs token-based key (`.p8`) and the app it sends for. */
export type ApnsSettings = Readonly<{
  /** The key's 10-character id (`kid`). */
  keyId: string;
  /** The Apple Developer team's 10-character id (`iss`). */
  teamId: string;
  /** The EC P-256 signing key, parsed: never printed by a log or an inspect. */
  privateKey: KeyObject;
  /** The app's bundle id (`apns-topic`). */
  topic: string;
}>;

/** The Firebase project's service account for FCM HTTP v1. */
export type FcmSettings = Readonly<{ projectId: string; key: ServiceAccountKey }>;

export type PushSettings = Readonly<{
  apns: ApnsSettings | undefined;
  fcm: FcmSettings | undefined;
}>;

export type Env = Readonly<Record<string, string | undefined>>;

const NODE_ENVS = ["development", "test", "production"] as const;
const MIN_SECRET_LENGTH = 32;

function required(env: Env, name: string): string {
  const value = env[name];
  if (value === undefined || value.trim() === "") {
    throw new Error(`${name} is required.`);
  }
  return value;
}

export function optional(env: Env, name: string): string | undefined {
  const value = env[name];
  return value === undefined || value.trim() === "" ? undefined : value;
}

export function whole(env: Env, name: string, fallback: string, min: number, max: number): number {
  const text = env[name] ?? fallback;
  const value = Number(text);
  if (!/^[0-9]+$/.test(text) || value < min || value > max) {
    throw new Error(`${name} must be a whole number from ${min} to ${max}.`);
  }
  return value;
}

const inProduction = (env: Env): boolean => env["NODE_ENV"] === "production";

/** Production must say how many proxies stand in front, because a wrong guess makes everyone share one address. */
function proxyHops(env: Env, nodeEnv: string): number {
  if (nodeEnv === "production" && optional(env, "TRUST_PROXY_HOPS") === undefined) {
    throw new Error(
      "TRUST_PROXY_HOPS is required in production: the number of proxies that add to X-Forwarded-For in front of the API (1 on CranL: the edge; the web app's forwarder passes it through, ADR-113).",
    );
  }
  return whole(env, "TRUST_PROXY_HOPS", "1", 0, 10);
}

/** An address people open: an origin only, over https (plain http only outside production, as `MEDIA_ORIGIN`). */
function origin(env: Env, name: string): string {
  const text = required(env, name);
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    throw new Error(`${name} must be an origin like https://app.example.com.`);
  }
  if (url.origin !== text) {
    throw new Error(`${name} must be an origin only (no path or trailing slash).`);
  }
  if (url.protocol !== "https:" && (inProduction(env) || url.protocol !== "http:")) {
    throw new Error(`${name} must start with https:// (http:// only outside production).`);
  }
  return text;
}

const EMAIL_ADDRESS = /^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i;

function emailAddress(env: Env, name: string): string {
  const text = required(env, name);
  if (!EMAIL_ADDRESS.test(text)) {
    throw new Error(`${name} must be one email address like questify@nafes.com.`);
  }
  return text;
}

const optionalEmailAddress = (env: Env, name: string): string | undefined =>
  optional(env, name) === undefined ? undefined : emailAddress(env, name);

/** Google's token endpoint: the only address a service account's signed request (Gmail or FCM) is ever sent to. */
const GOOGLE_TOKEN_URI = "https://oauth2.googleapis.com/token";

/** The Gmail service account key; its token address must be Google's own, so a doctored key cannot redirect the signed request. */
function gmailKey(env: Env): ServiceAccountKey {
  const key = parseServiceAccountKey(
    required(env, "GMAIL_SERVICE_ACCOUNT_KEY"),
    "GMAIL_SERVICE_ACCOUNT_KEY",
  );
  if (key.tokenUri !== GOOGLE_TOKEN_URI) {
    throw new Error(`GMAIL_SERVICE_ACCOUNT_KEY's token_uri must be ${GOOGLE_TOKEN_URI}.`);
  }
  return key;
}

/**
 * The `AUTH_SECRET` held over a rotation (w2-crypto 4), as the reward code keys (ADR-725): both settings or neither, an
 * id and a secret of its own. Messages name the setting, never a value.
 *
 * @throws Error when only one of the two is set, the id is not 1 to 255 or equals `AUTH_KEY_ID`, or the secret is
 *   shorter than 32 characters or equals `AUTH_SECRET`.
 */
function previousAuthSecret(
  env: Env,
  current: Readonly<{ id: number; secret: string }>,
): AuthConfig["previous"] {
  const secret = optional(env, "AUTH_PREVIOUS_SECRET");
  const id = optional(env, "AUTH_PREVIOUS_KEY_ID");
  if ((secret === undefined) !== (id === undefined)) {
    throw new Error(
      "AUTH_PREVIOUS_SECRET and AUTH_PREVIOUS_KEY_ID go together: set both during a rotation, or neither.",
    );
  }
  if (secret === undefined) {
    return undefined;
  }
  const previous = {
    id: keyId(env, "AUTH_PREVIOUS_KEY_ID"),
    secret: longSecret(env, "AUTH_PREVIOUS_SECRET"),
  };
  if (previous.id === current.id) {
    throw new Error(
      "AUTH_PREVIOUS_KEY_ID must differ from AUTH_KEY_ID: each secret has its own key id.",
    );
  }
  if (previous.secret === current.secret) {
    throw new Error(
      "AUTH_PREVIOUS_SECRET must differ from AUTH_SECRET: a rotation needs a new secret.",
    );
  }
  return previous;
}

/**
 * `DASHBOARD_ORIGIN` (required) and `CONSOLE_ORIGIN` (optional, T-810d): when set, an origin only and another host.
 *
 * @throws Error naming the setting.
 */
function staffOrigins(env: Env): Pick<AuthConfig, "dashboardOrigin" | "consoleOrigin"> {
  const dashboardOrigin = origin(env, "DASHBOARD_ORIGIN");
  const consoleOrigin =
    optional(env, "CONSOLE_ORIGIN") === undefined ? undefined : origin(env, "CONSOLE_ORIGIN");
  if (consoleOrigin === dashboardOrigin) {
    throw new Error(
      `CONSOLE_ORIGIN must be a different host from DASHBOARD_ORIGIN (both are "${consoleOrigin}"); use the console's own host, such as https://console.questify.nafes.com, or leave it unset.`,
    );
  }
  return { dashboardOrigin, consoleOrigin };
}

export function authConfig(env: Env): AuthConfig {
  const secret = required(env, "AUTH_SECRET");
  if (secret.length < MIN_SECRET_LENGTH) {
    throw new Error(`AUTH_SECRET must be at least ${MIN_SECRET_LENGTH} characters.`);
  }
  const resendKey = optional(env, "RESEND_API_KEY");
  const resendFrom = optional(env, "RESEND_FROM");
  if ((resendKey === undefined) !== (resendFrom === undefined)) {
    throw new Error(
      "RESEND_API_KEY and RESEND_FROM go together: Resend only sends from an address on a verified domain.",
    );
  }
  const keyIdNow = keyId(env, "AUTH_KEY_ID");
  return {
    secret,
    keyId: keyIdNow,
    previous: previousAuthSecret(env, { id: keyIdNow, secret }),
    ...staffOrigins(env),
    gmail: {
      key: gmailKey(env),
      from: emailAddress(env, "MAIL_FROM"),
      actAs: optionalEmailAddress(env, "GMAIL_ACT_AS"),
    },
    resend:
      resendKey !== undefined && resendFrom !== undefined
        ? { apiKey: resendKey, from: resendFrom }
        : undefined,
    securityAlertEmail: inProduction(env)
      ? emailAddress(env, "SECURITY_ALERT_EMAIL")
      : optionalEmailAddress(env, "SECURITY_ALERT_EMAIL"),
  };
}

const OWN_SECRETS = [
  "AUTH_SECRET",
  "QR_SECRET",
  "REWARD_CODE_SECRET",
  "MEDIA_URL_SECRET",
  "AUTH_PREVIOUS_SECRET",
  "REWARD_CODE_PREVIOUS_SECRET",
] as const;

/**
 * Each of our own secrets opens one thing, so in production no two may be the same.
 *
 * @throws Error naming the two settings, never a value.
 */
function secretsDiffer(env: Env): void {
  const names = new Map<string, string>();
  for (const name of OWN_SECRETS) {
    const secret = optional(env, name)?.trim();
    if (secret === undefined) {
      continue;
    }
    const other = names.get(secret);
    if (other !== undefined) {
      throw new Error(`${name} must differ from ${other}: each secret has its own value.`);
    }
    names.set(secret, name);
  }
}

const storeLinks = (env: Env): StoreLinks => ({
  ios: storeLink(env, "APP_STORE_URL") ?? null,
  android: storeLink(env, "PLAY_STORE_URL") ?? null,
});

/**
 * Reads and checks the settings from environment variables (12-factor).
 *
 * @throws Error naming the variable when a value is missing or not valid.
 */
export function loadConfig(env: Env): AppConfig {
  const nodeEnv = env["NODE_ENV"] ?? "development";
  if (!NODE_ENVS.includes(nodeEnv as (typeof NODE_ENVS)[number])) {
    throw new Error(`NODE_ENV must be one of ${NODE_ENVS.join(", ")}; got "${nodeEnv}".`);
  }

  const minAppVersion = env["MIN_APP_VERSION"] ?? "1.0.0";
  if (!/^[0-9]+(\.[0-9]+){1,2}$/.test(minAppVersion)) {
    throw new Error(`MIN_APP_VERSION must look like 1.2.3; got "${minAppVersion}".`);
  }
  if (nodeEnv === "production") {
    secretsDiffer(env);
  }

  return {
    nodeEnv: nodeEnv as AppConfig["nodeEnv"],
    host: env["HOST"] ?? "0.0.0.0",
    port: whole(env, "PORT", "3000", 1, 65_535),
    minAppVersion,
    stores: storeLinks(env),
    releaseSha: env["RELEASE_SHA"] ?? "dev",
    databaseUrl: required(env, "DATABASE_URL"),
    databasePoolSize: whole(env, "DATABASE_POOL_SIZE", "10", 1, 200),
    trustProxyHops: proxyHops(env, nodeEnv),
    auth: authConfig(env),
    qrSecret: longSecret(env, "QR_SECRET"),
    rewardCodes: rewardCodeSettings(env),
    msegat: msegat(env, nodeEnv),
    msegatPromoSender: msegatPromoSender(env),
    redisUrl: redisUrl(env, nodeEnv),
    push: { apns: apns(env), fcm: fcm(env) },
    storage: storageSettings(env, nodeEnv),
    s3Ignored: s3Ignored(env),
    integrity: { play: playIntegrity(env), appAttest: appAttest(env) },
  };
}

function redisUrl(env: Env, nodeEnv: string): string | undefined {
  const text = nodeEnv === "production" ? required(env, "REDIS_URL") : optional(env, "REDIS_URL");
  if (text === undefined) {
    return undefined;
  }
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    throw new Error("REDIS_URL must be a URL like redis://host:6379 or rediss://host:6380.");
  }
  if (url.protocol !== "redis:" && url.protocol !== "rediss:") {
    throw new Error(`REDIS_URL must start with redis:// or rediss://; got "${url.protocol}".`);
  }
  return text;
}

const MSEGAT_NAMES = ["MSEGAT_USERNAME", "MSEGAT_API_KEY", "MSEGAT_SENDER"] as const;

/** All three or none; production needs them, since players sign in by phone first (FR-106). */
function msegat(env: Env, nodeEnv: string): AppConfig["msegat"] {
  const set = MSEGAT_NAMES.filter((name) => optional(env, name) !== undefined);
  if (set.length === 0 && nodeEnv !== "production") {
    return undefined;
  }
  if (set.length !== MSEGAT_NAMES.length) {
    throw new Error(
      `${MSEGAT_NAMES.join(", ")} are required together${nodeEnv === "production" ? " in production" : ""}: the Msegat user name, API key and activated services sender.`,
    );
  }
  return {
    userName: required(env, "MSEGAT_USERNAME"),
    apiKey: required(env, "MSEGAT_API_KEY"),
    sender: required(env, "MSEGAT_SENDER"),
  };
}

/**
 * Optional; it rides on the Msegat account. A promotion must never leave from the service sender (FR-1112), so the
 * server does not start when the two names are the same.
 */
function msegatPromoSender(env: Env): string | undefined {
  const promo = optional(env, "MSEGAT_PROMO_SENDER");
  if (promo === undefined) {
    return undefined;
  }
  const service = optional(env, "MSEGAT_SENDER");
  if (service === undefined) {
    throw new Error(
      "MSEGAT_PROMO_SENDER needs the Msegat account (MSEGAT_USERNAME, MSEGAT_API_KEY, MSEGAT_SENDER).",
    );
  }
  if (promo.trim().toLowerCase() === service.trim().toLowerCase()) {
    throw new Error(
      'MSEGAT_PROMO_SENDER must not be MSEGAT_SENDER: promotions go only from the registered "-AD" sender (FR-1112).',
    );
  }
  return promo.trim();
}

/** Required in every environment: a missing key must stop the server, never fall back to a known one. */
function longSecret(env: Env, name: string): string {
  const secret = required(env, name);
  if (secret.length < MIN_SECRET_LENGTH) {
    throw new Error(`${name} must be at least ${MIN_SECRET_LENGTH} characters.`);
  }
  return secret;
}

function keyId(env: Env, name: string): number {
  return whole(env, name, "1", 1, 255);
}

/**
 * The reward code secrets (ADR-725): the current one with its id (default 1, today's secret), and optionally the
 * previous one with its own id while a rotation's re-seal runs. Shared by the API and `reward-codes.cjs`, so both
 * refuse the same settings. Messages name the setting, never a value.
 *
 * @throws Error when an id is not 1 to 255, only one of the two previous settings is set, the ids are equal, the
 *   previous secret equals the current one, or a secret is shorter than 32 characters.
 */
export function rewardCodeSettings(env: Env): RewardCodeSettings {
  const current: RewardCodeSecret = {
    id: keyId(env, "REWARD_CODE_KEY_ID"),
    secret: longSecret(env, "REWARD_CODE_SECRET"),
  };
  const previousSecret = optional(env, "REWARD_CODE_PREVIOUS_SECRET");
  const previousId = optional(env, "REWARD_CODE_PREVIOUS_KEY_ID");
  if ((previousSecret === undefined) !== (previousId === undefined)) {
    throw new Error(
      "REWARD_CODE_PREVIOUS_SECRET and REWARD_CODE_PREVIOUS_KEY_ID go together: set both during a rotation, or neither.",
    );
  }
  if (previousSecret === undefined) {
    return { current, previous: undefined };
  }
  const previous: RewardCodeSecret = {
    id: keyId(env, "REWARD_CODE_PREVIOUS_KEY_ID"),
    secret: longSecret(env, "REWARD_CODE_PREVIOUS_SECRET"),
  };
  if (previous.id === current.id) {
    throw new Error(
      "REWARD_CODE_PREVIOUS_KEY_ID must differ from REWARD_CODE_KEY_ID: each secret has its own key id.",
    );
  }
  if (previous.secret === current.secret) {
    throw new Error(
      "REWARD_CODE_PREVIOUS_SECRET must differ from REWARD_CODE_SECRET: a rotation needs a new secret.",
    );
  }
  return { current, previous };
}

const APNS_NAMES = ["APNS_KEY_ID", "APNS_TEAM_ID", "APNS_PRIVATE_KEY", "APNS_TOPIC"] as const;
/** Apple's key ids and team ids: 10 capital letters and digits. */
const APPLE_ID = /^[A-Z0-9]{10}$/;
/** A bundle id: two or more dot-separated parts of letters, digits and hyphens. */
const BUNDLE_ID = /^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;
/** A Google Cloud project id: 6 to 30 lowercase letters, digits and hyphens, starting with a letter. */
const PROJECT_ID = /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/;

/** The text as it is when it starts with `start`, else decoded from base64 (for a secret store that keeps one line). */
function plainOrBase64(text: string, start: string): string {
  const trimmed = text.trim();
  return trimmed.startsWith(start) ? trimmed : Buffer.from(trimmed, "base64").toString("utf8");
}

/** The private key in `pem` when it is of `type` (and on `curve`), else null. */
function privateKeyOf(pem: string, type: "ec" | "rsa", curve?: string): KeyObject | null {
  let key: KeyObject;
  try {
    key = createPrivateKey(pem);
  } catch {
    return null;
  }
  const curveMatches = curve === undefined || key.asymmetricKeyDetails?.namedCurve === curve;
  return key.asymmetricKeyType === type && curveMatches ? key : null;
}

function appleId(env: Env, name: string): string {
  const text = required(env, name).trim();
  if (!APPLE_ID.test(text)) {
    throw new Error(
      `${name} must be the 10-character id from the Apple Developer account (capital letters and digits).`,
    );
  }
  return text;
}

/**
 * The APNs settings, all four or none (ADR-344 (3)): the key must be an EC P-256 private key (the `.p8`, as PEM or its
 * base64), the key and team ids 10 letters or digits, the topic a bundle id. None: iPhones get no push and the server
 * still starts. Errors name the setting, never its value.
 */
function apns(env: Env): ApnsSettings | undefined {
  const missing = APNS_NAMES.filter((name) => optional(env, name) === undefined);
  if (missing.length === APNS_NAMES.length) {
    return undefined;
  }
  if (missing.length > 0) {
    throw new Error(
      `${APNS_NAMES.join(", ")} are required together for iPhone push; missing: ${missing.join(", ")}.`,
    );
  }
  const privateKey = privateKeyOf(
    plainOrBase64(required(env, "APNS_PRIVATE_KEY"), "-----BEGIN"),
    "ec",
    "prime256v1",
  );
  if (privateKey === null) {
    throw new Error(
      "APNS_PRIVATE_KEY must be the .p8 key from the Apple Developer account: an EC P-256 private key in PEM, or its base64.",
    );
  }
  const topic = required(env, "APNS_TOPIC").trim();
  if (!BUNDLE_ID.test(topic)) {
    throw new Error("APNS_TOPIC must be the app's bundle id, like app.questify.mobile.");
  }
  return {
    keyId: appleId(env, "APNS_KEY_ID"),
    teamId: appleId(env, "APNS_TEAM_ID"),
    privateKey,
    topic,
  };
}

/**
 * The FCM settings (ADR-344 (3)): the Firebase project's service account key file, as JSON or its base64, with a
 * project id, an RSA private key and Google's own token address. None: Android phones get no push and the server still
 * starts. Errors name the setting and the field, never a value.
 */
function fcm(env: Env): FcmSettings | undefined {
  const text = optional(env, "FCM_SERVICE_ACCOUNT");
  if (text === undefined) {
    return undefined;
  }
  const fields = readServiceAccount(plainOrBase64(text, "{"), "FCM_SERVICE_ACCOUNT", [
    "project_id",
    "client_email",
    "private_key",
    "token_uri",
  ]);
  if (!PROJECT_ID.test(fields.project_id)) {
    throw new Error("FCM_SERVICE_ACCOUNT's project_id is not a Google Cloud project id.");
  }
  const privateKey = privateKeyOf(fields.private_key, "rsa");
  if (privateKey === null) {
    throw new Error(
      "FCM_SERVICE_ACCOUNT's private_key is not an RSA private key in PEM: download the key file again.",
    );
  }
  if (fields.token_uri !== GOOGLE_TOKEN_URI) {
    throw new Error(`FCM_SERVICE_ACCOUNT's token_uri must be ${GOOGLE_TOKEN_URI}.`);
  }
  return {
    projectId: fields.project_id,
    key: { clientEmail: fields.client_email, privateKey, tokenUri: fields.token_uri },
  };
}

const PLAY_NAMES = ["PLAY_INTEGRITY_SERVICE_ACCOUNT", "PLAY_INTEGRITY_PACKAGE"] as const;
const APP_ATTEST_NAMES = ["APP_ATTEST_TEAM_ID", "APP_ATTEST_BUNDLE_ID"] as const;
const ANDROID_PACKAGE = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/;

/** Whether `names` are all set (true) or none (false); some set is an error naming the missing ones. */
function allOrNone(env: Env, names: readonly string[], what: string): boolean {
  const missing = names.filter((name) => optional(env, name) === undefined);
  if (missing.length === names.length) {
    return false;
  }
  if (missing.length > 0) {
    throw new Error(
      `${names.join(", ")} are required together for ${what}; missing: ${missing.join(", ")}.`,
    );
  }
  return true;
}

/**
 * The Play Integrity settings (T-812): a Google Cloud service account key file (JSON or its base64) with Google's own
 * token address, and the app's Android package. None: Android phones are not checked and the server still starts.
 * Errors name the setting, never its value.
 */
function playIntegrity(env: Env): PlayIntegritySettings | undefined {
  if (!allOrNone(env, PLAY_NAMES, "Play Integrity")) {
    return undefined;
  }
  const fields = readServiceAccount(
    plainOrBase64(required(env, "PLAY_INTEGRITY_SERVICE_ACCOUNT"), "{"),
    "PLAY_INTEGRITY_SERVICE_ACCOUNT",
    ["client_email", "private_key", "token_uri"],
  );
  const privateKey = privateKeyOf(fields.private_key, "rsa");
  if (privateKey === null) {
    throw new Error(
      "PLAY_INTEGRITY_SERVICE_ACCOUNT's private_key is not an RSA private key in PEM: download the key file again.",
    );
  }
  if (fields.token_uri !== GOOGLE_TOKEN_URI) {
    throw new Error(`PLAY_INTEGRITY_SERVICE_ACCOUNT's token_uri must be ${GOOGLE_TOKEN_URI}.`);
  }
  const packageName = required(env, "PLAY_INTEGRITY_PACKAGE").trim();
  if (!ANDROID_PACKAGE.test(packageName)) {
    throw new Error(
      "PLAY_INTEGRITY_PACKAGE must be the app's Android package, like app.questify.mobile.",
    );
  }
  return {
    key: { clientEmail: fields.client_email, privateKey, tokenUri: fields.token_uri },
    packageName,
  };
}

/**
 * The App Attest settings (T-812): the Apple Developer team id and the app's bundle id, and APP_ATTEST_DEVELOPMENT=true
 * to take development keys too (never in production). None: iPhones are not checked and the server still starts.
 */
function appAttest(env: Env): AppAttestConfig | undefined {
  if (!allOrNone(env, APP_ATTEST_NAMES, "App Attest")) {
    return undefined;
  }
  const bundle = required(env, "APP_ATTEST_BUNDLE_ID").trim();
  if (!BUNDLE_ID.test(bundle)) {
    throw new Error("APP_ATTEST_BUNDLE_ID must be the app's bundle id, like app.questify.mobile.");
  }
  const development = optional(env, "APP_ATTEST_DEVELOPMENT");
  if (development !== undefined && development !== "true" && development !== "false") {
    throw new Error('APP_ATTEST_DEVELOPMENT must be "true" or "false".');
  }
  if (development === "true" && env["NODE_ENV"] === "production") {
    throw new Error("APP_ATTEST_DEVELOPMENT cannot be true in production.");
  }
  return {
    appId: `${appleId(env, "APP_ATTEST_TEAM_ID")}.${bundle}`,
    development: development === "true",
  };
}
