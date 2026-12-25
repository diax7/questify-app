import { useRef } from "react";
import { requestJson, type PostResult, type RequestOptions } from "#src/lib/post-json.ts";

export type RequestKey = ReturnType<typeof createRequestKey>;

/**
 * One Idempotency-Key per distinct request: a retry of the same one after a dropped answer replays the first answer
 * (nothing is made twice), a changed request takes a new key, and a finished one forgets its key. With `lifeMs` a key
 * that is older than that is forgotten too.
 */
export function createRequestKey(lifeMs = Number.POSITIVE_INFINITY) {
  let last: { signature: string; key: string; at: number } | null = null;
  return {
    keyFor: (signature: string): string => {
      if (last?.signature !== signature || Date.now() - last.at > lifeMs) {
        last = { signature, key: crypto.randomUUID(), at: Date.now() };
      }
      return last.key;
    },
    forget: () => {
      last = null;
    },
  };
}

export function useRequestKey(): RequestKey {
  const keys = useRef<RequestKey | null>(null);
  keys.current ??= createRequestKey();
  return keys.current;
}

/** How long something that got no answer is still the same request when it is sent once more. */
const LASTING_MS = 10 * 60_000;
const lasting = new Map<string, RequestKey>();

/**
 * The key slot of an address, for what is made there and stays made (a gift, an announcement). It outlives the form it
 * is sent from: a form that got no answer, was closed and is filled in the same way again still sends the same request.
 * Not for what is switched there and back: the second "on" within that time would only get the first one's answer.
 */
export function lastingKey(address: string): RequestKey {
  const keys = lasting.get(address) ?? createRequestKey(LASTING_MS);
  lasting.set(address, keys);
  return keys;
}

/**
 * One key slot per named call, for a screen whose calls overlap in time: a call that replaces another's key would
 * turn that one's retry into a new request (the first may already have been applied).
 */
export function createRequestKeys<Name extends string>(
  names: readonly Name[],
): Readonly<Record<Name, RequestKey>> {
  return Object.fromEntries(names.map((name) => [name, createRequestKey()])) as Record<
    Name,
    RequestKey
  >;
}

export function useRequestKeys<Name extends string>(
  names: readonly Name[],
): Readonly<Record<Name, RequestKey>> {
  const keys = useRef<Readonly<Record<Name, RequestKey>> | null>(null);
  keys.current ??= createRequestKeys(names);
  return keys.current;
}

/**
 * The one refusal that says "not yet" for this very request: the same key is still running. It is never stored under the
 * key; every other 4xx, `change_set_busy` included, is stored and would replay, so it ends the request.
 */
const NOT_FINAL_CODES: ReadonlySet<string> = new Set(["request_in_progress"]);

/**
 * Whether an answer ends the request, so the next call is a new one with a new key: a 2xx, or a 4xx other than the
 * same request still running. A dropped connection, a timeout and a 5xx are not final: the
 * first try may have been applied, and the same key brings back its stored answer.
 */
export function isFinalAnswer(result: PostResult): boolean {
  if (result.ok) {
    return true;
  }
  if (result.status === undefined || result.status === 0 || result.status >= 500) {
    return false;
  }
  return !NOT_FINAL_CODES.has(codeOf(result.body));
}

/** The API's `code` of an error answer, or an empty string. */
function codeOf(body: unknown): string {
  const code = typeof body === "object" && body !== null ? (body as { code?: unknown }).code : "";
  return typeof code === "string" ? code : "";
}

/** One call with the key of its signature; the key is forgotten once the answer is final. */
export async function keyedRequest(
  keys: RequestKey,
  signature: string,
  call: Readonly<{
    method: "POST" | "PUT" | "PATCH";
    path: string;
    payload: unknown;
    options?: RequestOptions;
  }>,
): Promise<PostResult> {
  const result = await requestJson(
    call.method,
    call.path,
    call.payload,
    { "idempotency-key": keys.keyFor(signature) },
    call.options,
  );
  if (isFinalAnswer(result)) {
    keys.forget();
  }
  return result;
}
