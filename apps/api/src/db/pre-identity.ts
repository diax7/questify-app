import type { Client, PoolClient } from "pg";
import { rollBack, setLocalSettings } from "#src/db/connection";

/**
 * How sign-in finds one row before it knows who the caller is. Each kind opens exactly one row:
 * the account with that email, or the session, challenge, password-reset link, pending sign-up or invite with that
 * token hash.
 */
export type Lookup =
  | Readonly<{ kind: "email"; email: string }>
  | Readonly<{ kind: "session"; tokenHash: string }>
  | Readonly<{ kind: "challenge"; tokenHash: string }>
  | Readonly<{ kind: "reset"; tokenHash: string }>
  | Readonly<{ kind: "signup"; tokenHash: string }>
  | Readonly<{ kind: "invite"; tokenHash: string }>;

/** What the work may do once it has found the row: continue as that user. */
export type Identify = Readonly<{
  /** Continue the same transaction as this staff user. The id must come from a database row. */
  promote: (staffUserId: string) => Promise<void>;
}>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HASH = /^[0-9a-f]{64}$/;
const EMAIL = /^[^\s@]+@[^\s@]+$/;
const MAX_EMAIL_LENGTH = 254;

const SETTINGS = [
  "app.organizer_id",
  "app.player_id",
  "app.staff_user_id",
  "app.is_admin",
  "app.device_id",
  "app.auth_email",
  "app.session_token_hash",
  "app.challenge_token_hash",
  "app.reset_token_hash",
  "app.signup_token_hash",
  "app.invite_token_hash",
] as const;

function checkedHash(name: string, value: string): string {
  if (!HASH.test(value)) {
    throw new RangeError(`${name} must be 64 lowercase hex characters.`);
  }
  return value;
}

const hasControlCharacter = (text: string): boolean =>
  [...text].some((character) => {
    const code = character.codePointAt(0) ?? 0;
    return code < 0x20 || code === 0x7f;
  });

function checkedEmail(email: string): string {
  if (
    email.length > MAX_EMAIL_LENGTH ||
    email !== email.toLowerCase() ||
    hasControlCharacter(email) ||
    !EMAIL.test(email)
  ) {
    throw new RangeError("email must be a normalized (lowercase) address.");
  }
  return email;
}

/** The setting each token kind opens. A Map, so an inherited name (`toString`) is never a kind. */
const TOKEN_SETTINGS: ReadonlyMap<string, string> = new Map([
  ["session", "app.session_token_hash"],
  ["challenge", "app.challenge_token_hash"],
  ["reset", "app.reset_token_hash"],
  ["signup", "app.signup_token_hash"],
  ["invite", "app.invite_token_hash"],
]);

function lookupSetting(lookup: Lookup): readonly [string, string] {
  if (lookup.kind === "email") {
    return ["app.auth_email", checkedEmail(lookup.email)];
  }
  const setting = TOKEN_SETTINGS.get(lookup.kind);
  if (setting === undefined) {
    throw new RangeError("lookup kind is not one sign-in knows.");
  }
  return [setting, checkedHash("tokenHash", lookup.tokenHash)];
}

/**
 * Runs `work` in one transaction that can see exactly the one row `lookup` names, and nothing else,
 * until `work` promotes itself to the user it found. Only sign-in code calls this; no request value
 * reaches a setting without the format checks above. These paths are a thinner wall than
 * `withRequestContext`, because trusted code (not the caller's identity) opens the row.
 *
 * @throws RangeError when the lookup value or a promoted id is malformed. Rolls back and rethrows when `work` throws,
 *   so callers return failures as values when the outcome must be recorded.
 */
export async function withPreIdentityContext<T>(
  client: Client | PoolClient,
  lookup: Lookup,
  work: (identify: Identify) => Promise<T>,
): Promise<T> {
  const [name, value] = lookupSetting(lookup);
  await client.query("BEGIN");
  try {
    await setLocalSettings(
      client,
      SETTINGS.map((setting) => [setting, setting === name ? value : ""] as const),
    );
    const result = await work({
      promote: async (staffUserId) => {
        if (!UUID.test(staffUserId)) {
          throw new RangeError("staffUserId must be a UUID.");
        }
        await setLocalSettings(client, [["app.staff_user_id", staffUserId]]);
      },
    });
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await rollBack(client, error);
    throw error;
  }
}
