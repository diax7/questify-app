import type { Client } from "pg";
import type { AuthKeys } from "#src/auth/keys";
import { addressBucket } from "#src/auth/normalize";
import { BUCKETS, type Bucket } from "#src/auth/throttle";

/** Writes `count` attempts into a limit's window, as if each was made `agoSeconds` ago. */
export const addAttempts = (
  owner: Client,
  window: Readonly<{ bucket: Bucket; key: Buffer }>,
  count: number,
  agoSeconds = 0,
) =>
  owner.query(
    `INSERT INTO auth_throttle (bucket, key, at)
     SELECT $1, $2, now() - make_interval(secs => $4) FROM generate_series(1, $3)`,
    [window.bucket, window.key, count, agoSeconds],
  );

/** How many attempts a limit's key holds, however old. */
export async function countAttempts(
  owner: Client,
  window: Readonly<{ bucket: Bucket; key: Buffer }>,
): Promise<number> {
  const { rows } = await owner.query<{ n: number }>(
    "SELECT count(*)::int AS n FROM auth_throttle WHERE bucket = $1 AND key = $2",
    [window.bucket, window.key],
  );
  return rows[0]?.n ?? -1;
}

const CODE_WAITS: readonly Bucket[] = [
  BUCKETS.playerCodeWait,
  BUCKETS.signInCodeWait,
  BUCKETS.signupCodeWait,
];

/** Lets the minute after every code sent so far pass, so its contact may ask again; the hourly and daily counts stay. */
export const endCodeWaits = (owner: Client) =>
  owner.query("UPDATE auth_throttle SET at = at - interval '61 seconds' WHERE bucket = ANY ($1)", [
    CODE_WAITS,
  ]);

/** The window of `bucket` that a client address counts in. */
export const addressWindow = (keys: Pick<AuthKeys, "addressKey">, bucket: Bucket, ip: string) => ({
  bucket,
  key: keys.addressKey(addressBucket(ip)),
});
