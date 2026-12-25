import {
  equipmentSchema,
  lockerSchema,
  publicProfileSchema,
  type LockerEntry,
  type ProfilePatch,
  type PublicProfile,
} from "@questify/shared";
import type { Session } from "#src/api/session.ts";
import { readBlocks } from "#src/questify/blocks-api.ts";
export { lockerSchema, publicProfileSchema } from "@questify/shared";
export type { LockerEntry, PublicProfile } from "@questify/shared";
export const equipmentOf = (value: unknown) => {
  const parsed = equipmentSchema.safeParse(value);
  return parsed.success ? parsed.data : { character: null, frame: null, title: null };
};
export async function lockerPage(session: Session, cursor?: string) {
  const result = await session.request({
    method: "GET",
    path: `/v1/me/locker${cursor === undefined ? "" : `?cursor=${encodeURIComponent(cursor)}`}`,
  });
  const parsed = result.kind === "ok" ? lockerSchema.safeParse(result.body) : null;
  return parsed?.success === true ? parsed.data : null;
}

/** More than anybody can own: a server that never ends its list must not hold the page. */
const MOST = 600;

/** Everything a player owns, the newest first; null when a part of it could not be read. */
export async function wholeLocker(session: Session): Promise<readonly LockerEntry[] | null> {
  const after = async (
    before: readonly LockerEntry[],
    cursor?: string,
  ): Promise<readonly LockerEntry[] | null> => {
    const page = await lockerPage(session, cursor);
    if (page === null) return null;
    const entries = [...before, ...page.items];
    return page.nextCursor === null || entries.length >= MOST
      ? entries
      : after(entries, page.nextCursor);
  };
  return after([]);
}

/**
 * What other players see of a player; "gone" where there is nobody to see, which is also the answer about an account that
 * one of the two has blocked. Null when it could not be read.
 */
export async function findPlayer(
  session: Pick<Session, "request">,
  username: string,
): Promise<PublicProfile | "gone" | null> {
  const answer = await session.request({
    method: "GET",
    path: `/v1/players/${encodeURIComponent(username)}`,
  });
  if (answer.kind === "error" && answer.status === 404) return "gone";
  const parsed = answer.kind === "ok" ? publicProfileSchema.safeParse(answer.body) : null;
  return parsed?.success === true ? parsed.data : null;
}

/**
 * The same for a player's own page. Whom the reader has blocked is not found there either, but the reader's own list names
 * them: then the page can say so and offer the way back.
 */
export async function seePlayer(
  session: Pick<Session, "request">,
  username: string,
): Promise<PublicProfile | "blocked" | "gone" | null> {
  const found = await findPlayer(session, username);
  if (found !== "gone") return found;
  const [name, blocks] = [username.toLowerCase(), await readBlocks(session)];
  return blocks?.some((one) => one.username.toLowerCase() === name) === true ? "blocked" : "gone";
}

export const saveProfile = (session: Pick<Session, "request">, patch: ProfilePatch) =>
  session.request({ method: "PATCH", path: "/v1/me", body: patch });
export const seeItems = async (session: Session, itemIds: string[]) =>
  (await session.request({ method: "POST", path: "/v1/me/locker/seen", body: { itemIds } }))
    .kind === "ok";
