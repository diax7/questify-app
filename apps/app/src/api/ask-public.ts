import type { ApiResult, Client } from "#src/api/client.ts";
import type { Session } from "#src/api/session.ts";

/** The app's two ways to the server: as a guest, and as the player who is signed in here. */
export type Api = Readonly<{ client: Client; session: Pick<Session, "request"> }>;

/**
 * Reads what anybody may read, as the player when somebody is signed in here: a code that was typed wrong then counts
 * for this player alone, and not for everybody on the same Wi-Fi (ADR-847).
 */
export async function askPublic({ client, session }: Api, path: string): Promise<ApiResult> {
  const answer = await session.request({ method: "GET", path });
  return answer.kind === "signed_out" ? client.request({ method: "GET", path }) : answer;
}
