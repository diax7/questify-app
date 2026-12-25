import { settleAnswerOf } from "#src/lib/community.ts";
import { requestJson, type PostResult } from "#src/lib/post-json.ts";
import { errorCodeOf } from "#src/lib/sign-in-errors.ts";

/** How often one press settles again, because points are still being counted or more is owed, before it stops. */
export const MOST_CALLS = 12;
/** The wait the API asks for while the last points of a goal are still being counted (`Retry-After`). */
const COUNTING_MS = 5000;

type Ways = Readonly<{
  send: (path: string) => Promise<PostResult>;
  wait: (ms: number) => Promise<unknown>;
}>;

/** Every call is a request of its own: the next one pays what the one before it left. */
const REAL: Ways = {
  send: (path) => requestJson("POST", path, {}, { "idempotency-key": crypto.randomUUID() }),
  wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

/** All of it is paid, or some is left after the last call; `refused` is an answer that was neither. */
export type Settled = Readonly<{ paid: boolean; refused?: PostResult }>;

/** What one call has done: everything is paid, more is owed, points are still being counted, or it was refused. */
function reading({ ok, body }: PostResult): "paid" | "again" | "counting" | "refused" {
  const answer = ok ? settleAnswerOf(body) : undefined;
  if (answer !== undefined) {
    return answer.status === "paid" ? "paid" : "again";
  }
  return errorCodeOf(body) === "community_settling" ? "counting" : "refused";
}

/**
 * Counts the last points of every community goal whose time is up and pays what is owed, call after call until nothing is
 * left (T-306b, ADR-226).
 */
export async function settleGoals(api: string, { send, wait }: Ways = REAL): Promise<Settled> {
  for (let call = 0; call < MOST_CALLS; call += 1) {
    const result = await send(`${api}/community/settle`);
    const says = reading(result);
    if (says === "paid") {
      return { paid: true };
    }
    if (says === "refused") {
      return { paid: false, refused: result };
    }
    if (says === "counting") {
      await wait(COUNTING_MS);
    }
  }
  return { paid: false };
}
