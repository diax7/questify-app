import { createHash } from "node:crypto";
import type { Client, PoolClient } from "pg";

type Db = Client | PoolClient;

export const BUCKETS = {
  profileRead: "profile_read",
  questifySync: "questify_sync",
  dailyAnswer: "daily_answer",
  dailyGuess: "daily_guess",
  marketingWrite: "marketing_write",
  marketingOptOut: "marketing_opt_out",
  pushDevice: "push_device",
  integrityChallenge: "integrity_challenge",
  integrityCheck: "integrity_check",
  invitationOpen: "invitation_open",
  surveyResultsOpen: "survey_results_open",
  failEmail: "fail_email",
  failAddress: "fail_address",
  challengeUser: "challenge_user",
  signInCodeWait: "sign_in_code_wait",
  resetEmail: "reset_email",
  resetAddress: "reset_address",
  signupEmail: "signup_email",
  signupCodeWait: "signup_code_wait",
  signupAddress: "signup_address",
  signupResendAddress: "signup_resend_address",
  signInResendAddress: "signin_resend_address",
  organizerCreate: "organizer_create",
  organizerRename: "organizer_rename",
  outboundMail: "outbound_mail",
  inviteOrganizer: "invite_organizer",
  inviteAddress: "invite_address",
  operatorInviteMail: "operator_invite_mail",
  codePlayerQuest: "code_player_quest",
  codePlayer: "code_player",
  codeDevice: "code_device",
  checkInPlayerQuest: "checkin_player_quest",
  playerCodeContact: "player_code_contact",
  playerCodeWait: "player_code_wait",
  playerCodeDevice: "player_code_device",
  playerCodeAddress: "player_code_address",
  playerEmailCodeAddress: "player_email_code_address",
  playerFailContact: "player_fail_contact",
  playerFailAddress: "player_fail_address",
  playerVerifiedContact: "player_verified_contact",
  playerVerifiedPhoneAddress: "player_verified_phone_address",
  playerVerifiedEmailAddress: "player_verified_email_address",
  smsPlatform: "sms_platform",
  playerEmailPlatform: "player_email_platform",
  joinCodeMiss: "join_code_miss",
  publicList: "public_list",
  guestContactProbe: "guest_contact_probe",
  contactCodePlayer: "contact_code_player",
  contactFailPlayer: "contact_fail_player",
  awardFind: "award_find",
  deskFind: "desk_find",
  meetPass: "meet_pass",
  meetState: "meet_state",
  meetRefused: "meet_refused",
  gameRound: "game_round",
  gameResult: "game_result",
  nfcPrepare: "nfc_prepare",
  nfcConfirm: "nfc_confirm",
  nfcTap: "nfc_tap",
  deviceRequest: "device_request",
  devicePoll: "device_poll",
  deviceWrite: "device_write",
  deviceScreenCode: "device_screen_code",
  deviceScene: "device_scene",
  operatorScreenCode: "operator_screen_code",
  kioskScan: "kiosk_scan",
  kioskBadCode: "kiosk_bad_code",
  liveCode: "live_code",
  ticketRead: "ticket_read",
  inboxRead: "inbox_read",
  ticketLookup: "ticket_lookup",
  consoleTicket: "console_ticket",
  consoleOrganizer: "console_organizer",
  consoleSuspend: "console_suspend",
  consoleHealth: "console_health",
  consoleAdmins: "console_admins",
  consoleFeatureUsage: "console_feature_usage",
  consoleReviewDemo: "console_review_demo",
  consoleReviewDemoWrite: "console_review_demo_write",
  consoleOverview: "console_overview",
  consoleActivity: "console_activity",
  consoleSessionEnd: "console_session_end",
  consoleCatalog: "console_catalog",
  consoleCatalogWrite: "console_catalog_write",
  consoleGroupPush: "console_group_push",
  consolePlayerSearch: "console_player_search",
  consolePlayerRead: "console_player_read",
  consolePlayerContact: "console_player_contact",
  consolePlayerChange: "console_player_change",
  consolePlayerBan: "console_player_ban",
  dataExportOwn: "data_export_own",
  consoleDataExport: "console_data_export",
  consoleDataErase: "console_data_erase",
  consoleWords: "console_words",
  consoleWordsWrite: "console_words_write",
  playerBlock: "player_block",
  consoleReports: "console_reports",
  consoleModeration: "console_moderation",
  consoleFlags: "console_flags",
  consoleOwnerEmail: "console_owner_email",
  consoleOwnerEmailChange: "console_owner_email_change",
  supportView: "support_view",
  emailChangeAddress: "email_change_address",
  accountBackAddress: "account_back_address",
  teamAlertMail: "team_alert_mail",
  stationToday: "station_today",
  deviceClaim: "device_claim",
  deviceMissEvent: "device_miss_event",
  deviceMissOrganizer: "device_miss_organizer",
  deviceMissPlatform: "device_miss_platform",
  featureRequest: "feature_request",
} as const;

export type Bucket = (typeof BUCKETS)[keyof typeof BUCKETS];

export type Window = Readonly<{ count: number; retryAfterSeconds: number }>;

/**
 * The advisory lock id of a key: its first 8 bytes, or with `bucket` those of a hash of both, so callers of one key
 * (an office's address) in different buckets never hold each other up while each bucket's count still cannot race.
 */
export const lockId = (key: Buffer, bucket?: Bucket): string =>
  (bucket === undefined
    ? key
    : createHash("sha256").update(bucket).update("\n").update(key).digest()
  )
    .readBigInt64BE(0)
    .toString();

/**
 * Takes a lock on a key (in `bucket`, when given) for the rest of the transaction, or says no without waiting. Counting
 * and recording under this lock cannot race, and a flood of requests for one key never parks pooled connections.
 */
export async function tryLock(db: Db, key: Buffer, bucket?: Bucket): Promise<boolean> {
  const { rows } = await db.query<{ locked: boolean }>(
    "SELECT pg_try_advisory_xact_lock($1::bigint) AS locked",
    [lockId(key, bucket)],
  );
  return rows[0]?.locked === true;
}

/**
 * Takes a lock on a key (in `bucket`, when given) for the rest of the transaction, waiting for it under the pool's lock
 * timeout. Only for callers that are already signed in and whose second call is not an attack (a console page reading
 * several tabs at once).
 */
export async function waitLock(db: Db, key: Buffer, bucket?: Bucket): Promise<void> {
  await db.query("SELECT pg_advisory_xact_lock($1::bigint)", [lockId(key, bucket)]);
}

/** How many attempts a key has in the window, and how long until the oldest one leaves it. */
export async function countRecent(
  db: Db,
  bucket: Bucket,
  key: Buffer,
  windowSeconds: number,
): Promise<Window> {
  const { rows } = await db.query<{ count: number; retry_after: number | null }>(
    `SELECT count(*)::int AS count,
            ceil(extract(epoch FROM min(at) + make_interval(secs => $3) - now()))::int AS retry_after
     FROM auth_throttle
     WHERE bucket = $1 AND key = $2 AND at > now() - make_interval(secs => $3)`,
    [bucket, key, windowSeconds],
  );
  const row = rows[0];
  return { count: row?.count ?? 0, retryAfterSeconds: Math.max(row?.retry_after ?? 0, 1) };
}

/** At most `max` attempts in `windowSeconds`. */
export type Limit = Readonly<{ max: number; windowSeconds: number }>;

/**
 * How many seconds until a key has room for one more attempt, or undefined when it has room now. That is when its
 * `max`-th newest attempt leaves the window: with a few more than `max` recorded (attempts that ran at the same
 * moment), waiting for the oldest alone would promise too early.
 */
export async function waitForRoom(
  db: Db,
  bucket: Bucket,
  key: Buffer,
  { max, windowSeconds }: Limit,
): Promise<number | undefined> {
  const { rows } = await db.query<{ wait: number }>(
    `SELECT greatest(ceil(extract(epoch FROM at + make_interval(secs => $3) - now())), 1)::int AS wait
     FROM auth_throttle
     WHERE bucket = $1 AND key = $2 AND at > now() - make_interval(secs => $3)
     ORDER BY at DESC
     OFFSET $4 LIMIT 1`,
    [bucket, key, windowSeconds, max - 1],
  );
  return rows[0]?.wait;
}

/**
 * How many attempts each of several windows holds, in one round trip (the sign-in rush, T-804b), answered in the order
 * given. A key may appear in more than one window (an hour and a day over the same rows).
 */
export async function countWindows(
  db: Db,
  windows: ReadonlyArray<Readonly<{ bucket: Bucket; key: Buffer; windowSeconds: number }>>,
): Promise<number[]> {
  const { rows } = await db.query<{ count: number }>(
    `SELECT count(t.at)::int AS count
     FROM unnest($1::text[], $2::bytea[], $3::int[]) WITH ORDINALITY AS w(bucket, key, secs, i)
     LEFT JOIN auth_throttle t
       ON t.bucket = w.bucket AND t.key = w.key AND t.at > now() - make_interval(secs => w.secs)
     GROUP BY w.i
     ORDER BY w.i`,
    [windows.map((w) => w.bucket), windows.map((w) => w.key), windows.map((w) => w.windowSeconds)],
  );
  return rows.map((row) => row.count);
}

/** Records one attempt for each bucket and key in one round trip. */
export async function recordMany(
  db: Db,
  attempts: ReadonlyArray<Readonly<{ bucket: Bucket; key: Buffer }>>,
): Promise<void> {
  await db.query(
    `INSERT INTO auth_throttle (bucket, key, at)
     SELECT a.bucket, a.key, clock_timestamp() FROM unnest($1::text[], $2::bytea[]) AS a(bucket, key)`,
    [attempts.map((a) => a.bucket), attempts.map((a) => a.key)],
  );
}

/** Records one attempt and returns its exact time (as text, so no precision is lost) to undo it later. */
export async function record(db: Db, bucket: Bucket, key: Buffer): Promise<string> {
  const { rows } = await db.query<{ at: string }>(
    "INSERT INTO auth_throttle (bucket, key, at) VALUES ($1, $2, clock_timestamp()) RETURNING at::text AS at",
    [bucket, key],
  );
  return rows[0]?.at ?? "";
}

/** Removes the attempt recorded at `at`, for example when the sign-in it was reserved for succeeded. */
export async function forget(db: Db, bucket: Bucket, key: Buffer, at: string): Promise<void> {
  await db.query(
    "DELETE FROM auth_throttle WHERE bucket = $1 AND key = $2 AND at = $3::timestamptz",
    [bucket, key, at],
  );
}

/** Removes every attempt of a key (the runbook's way to free a locked-out person). */
export async function clearKey(db: Db, bucket: Bucket, key: Buffer): Promise<void> {
  await db.query("DELETE FROM auth_throttle WHERE bucket = $1 AND key = $2", [bucket, key]);
}

/**
 * Deletes up to `most` attempts older than a day, the longest window there is, and answers how many went. In parts:
 * one DELETE of everything a busy month left would run into the statement limit, each time again.
 */
export async function sweepThrottle(db: Db, most: number): Promise<number> {
  const { rowCount } = await db.query(
    `DELETE FROM auth_throttle WHERE ctid = ANY (ARRAY(
       SELECT t.ctid FROM auth_throttle t WHERE t.at < now() - interval '1 day' LIMIT $1))`,
    [most],
  );
  return rowCount ?? 0;
}
