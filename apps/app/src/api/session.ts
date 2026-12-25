import type { ApiRequest, ApiResult, Client } from "#src/api/client.ts";

/** Where the session lives: the secure store on a phone (injected, so the logic runs in tests too). */
export type SecretStorage = Readonly<{
  get: (key: string) => Promise<string | null>;
  set: (key: string, value: string) => Promise<void>;
  delete: (key: string) => Promise<void>;
}>;

/** The tokens the API issues at sign-in, sign-up and refresh (`/v1/auth/verify`, `/signup`, `/refresh`). */
export type Issued = Readonly<{
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number;
}>;

type Pair = Readonly<{ access: string; refresh: string; expiresAt: number }>;

export type AuthedResult = ApiResult | Readonly<{ kind: "signed_out" }>;

export type Session = Readonly<{
  /**
   * Keeps a new sign-in's answer (verify, signup): the tokens on a phone, `signedIn: true` on the web, where the
   * forwarder holds them in its cookie. False when the answer is not a sign-in, and nothing is kept.
   */
  start: (body: unknown) => Promise<boolean>;
  signedIn: () => Promise<boolean>;
  /**
   * Calls a player route with the access token, refreshing first when it is about to end and once after a 401. A request
   * is never sent again under another sign-in than the one it was begun under: then it answers `signed_out`.
   */
  request: (request: Omit<ApiRequest, "accessToken">) => Promise<AuthedResult>;
  /**
   * Signs this device out at the API and here; true once nobody is signed in here. A phone forgets its tokens even when
   * the call fails. A browser's cookie goes only with the forwarder's answer: false without one, and the player stays
   * signed in.
   */
  signOut: () => Promise<boolean>;
  /** Called when the session ended on its own (a refused refresh), so the app can show sign-in. */
  onEnded: (listener: () => void) => () => void;
  /** Called when a write was refused for a new terms or privacy version (403 `legal_acceptance_required`), so the app can show its acceptance screen. */
  onLegalHold: (listener: () => void) => () => void;
}>;

/** One secure-store item: access, refresh and expiry are written together, so they can never tear apart. */
export const SESSION_KEY = "questify.session";

/** The account's own secure items besides the session: the cached My QR (ADR-137). They go with the account. */
export const MY_QR_KEY = "questify.myQr";

/** Whose things this phone keeps outside the secure store: the id of the player who was last signed in here. */
export const OWNER_KEY = "questify.player";

/** Refresh when less than this is left (the API's access token lives an hour). */
const REFRESH_MARGIN_MS = 60_000;

export type SessionDeps = Readonly<{ client: Client; storage: SecretStorage; now?: () => number }>;

// Stryker disable next-line ConditionalExpression,LogicalOperator: equivalent: `load` reads it inside a try, which turns a null into "no session" either way
const isPair = (value: unknown): value is Pair =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as Pair).access === "string" &&
  typeof (value as Pair).refresh === "string" &&
  typeof (value as Pair).expiresAt === "number";

// Stryker disable next-line ConditionalExpression,LogicalOperator: equivalent for the answers the API can send: a string or null body has no token fields
const isIssued = (value: unknown): value is Issued =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as Issued).accessToken === "string" &&
  typeof (value as Issued).refreshToken === "string" &&
  typeof (value as Issued).expiresInSeconds === "number";

/** A set of listeners that can be called together. */
export function createNotifier() {
  const listeners = new Set<() => void>();
  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    notify: () => {
      for (const listener of listeners) {
        listener();
      }
    },
  };
}

/** A write refused for unaccepted legal documents tells the app to reload the profile, whose gate then asks. */
export function announceHold<T extends AuthedResult>(
  held: ReturnType<typeof createNotifier>,
  answer: T,
): T {
  if (answer.kind === "error" && answer.code === "legal_acceptance_required") {
    held.notify();
  }
  return answer;
}

type Refreshed = "refreshed" | "ended" | "unreachable";

/** The session's secure items: the pair, read and written as one, and the account's own items besides it. */
export function createSessionStore(storage: SecretStorage, now: () => number) {
  /** Another account on this phone must never show the last one's code, offline included. */
  const dropAccountItems = async () => {
    try {
      await storage.delete(MY_QR_KEY);
    } catch {
      // Worst case the next sign-in's first My QR read replaces it.
    }
  };

  /** Deletes the stored pair; a store that fails to delete is reported to nobody, the pair is unusable anyway. */
  const forget = async () => {
    try {
      await storage.delete(SESSION_KEY);
    } catch {
      // The next read fails the same way and answers "no session".
    }
    await dropAccountItems();
  };

  /**
   * The stored pair. A store that cannot be read (Android's keystore can lose its key and fail to decrypt) is a lost
   * session: the item is deleted and the answer is "no session", never a rejected promise at launch.
   */
  const load = async (): Promise<Pair | undefined> => {
    let raw: string | null;
    try {
      raw = await storage.get(SESSION_KEY);
    } catch {
      await forget();
      return undefined;
    }
    if (raw === null) {
      return undefined;
    }
    try {
      const parsed: unknown = JSON.parse(raw);
      return isPair(parsed) ? parsed : undefined;
    } catch {
      return undefined;
    }
  };

  const save = (issued: Issued) =>
    storage.set(
      SESSION_KEY,
      JSON.stringify({
        access: issued.accessToken,
        refresh: issued.refreshToken,
        expiresAt: now() + issued.expiresInSeconds * 1000,
      } satisfies Pair),
    );

  return { dropAccountItems, forget, load, save };
}

export type SessionStore = ReturnType<typeof createSessionStore>;

/**
 * The one refresh in flight at a time: two would present the same refresh token, and the API ends the device's sign-in
 * on a reuse it cannot explain. Only a 401 from the refresh ends the session (`end`). A refresh that starts while the
 * player signs out (`signingOut`, read once at its start) still calls, but its answer is dropped: it neither saves a
 * pair after the sign-out's delete nor ends the session, so a chosen sign-out is never "your session ended".
 */
export function createRefresher(
  deps: Readonly<{
    client: Client;
    store: SessionStore;
    end: () => Promise<void>;
    signingOut?: () => boolean;
  }>,
) {
  const { client, store, end } = deps;
  const signingOut = deps.signingOut ?? (() => false);
  let inFlight: Promise<Refreshed> | undefined;

  const runRefresh = async (late: boolean): Promise<Refreshed> => {
    const pair = await store.load();
    if (pair === undefined) {
      return "ended";
    }
    const answer = await client.request({
      method: "POST",
      path: "/v1/auth/refresh",
      body: { refreshToken: pair.refresh },
    });
    if (late) {
      return "ended";
    }
    if (answer.kind === "ok" && isIssued(answer.body)) {
      try {
        await store.save(answer.body);
      } catch {
        // The old pair stays; the API's grace gives a fresh pair for it on the next try.
        return "unreachable";
      }
      return "refreshed";
    }
    if (answer.kind === "error" && answer.status === 401) {
      await end();
      return "ended";
    }
    return "unreachable";
  };

  const refresh = (): Promise<Refreshed> => {
    inFlight ??= runRefresh(signingOut()).finally(() => {
      inFlight = undefined;
    });
    return inFlight;
  };

  /** The refresh in flight now, if any, settled; its failure is not the caller's. */
  const settled = () => inFlight?.catch(() => undefined);

  return { refresh, settled };
}

/**
 * The player's session on this device (T-107's rotating tokens), one refresh in flight at a time (`createRefresher`).
 * A network failure or any refresh answer but a 401 keeps the tokens for the next try, inside the API's 60-second grace
 * for a lost answer.
 */
export function createSession(deps: SessionDeps): Session {
  const now = deps.now ?? Date.now;
  const ended = createNotifier();
  const held = createNotifier();
  const store = createSessionStore(deps.storage, now);
  const { dropAccountItems, forget, load, save } = store;
  // The sign-out under way, shared by every call meanwhile. A chosen sign-out is not "your session ended".
  let leaving: Promise<boolean> | undefined;
  /** How often somebody signed in here: another number means that whoever began a request has gone. */
  let signIns = 0;

  const end = async () => {
    await forget();
    if (leaving !== undefined) {
      return;
    }
    ended.notify();
  };

  const { refresh, settled } = createRefresher({
    client: deps.client,
    store,
    end,
    signingOut: () => leaving !== undefined,
  });

  const leave = async (): Promise<boolean> => {
    // A refresh in flight would rotate the token: wait for it, then sign out with the newest one.
    await settled();
    const pair = await load();
    if (pair !== undefined) {
      await deps.client.request({
        method: "POST",
        path: "/v1/auth/logout",
        body: { refreshToken: pair.refresh },
      });
    }
    await forget();
    return true;
  };

  /** The access token to use now, refreshed first when it is about to end. */
  const access = async (): Promise<string | undefined> => {
    const pair = await load();
    if (pair === undefined) {
      return undefined;
    }
    if (pair.expiresAt - now() > REFRESH_MARGIN_MS) {
      return pair.access;
    }
    const refreshed = await refresh();
    return refreshed === "ended" ? undefined : (await load())?.access;
  };

  /** After a 401: a token another request already renewed, or a refresh, or why there is none. */
  const renewed = async (used: string): Promise<string | AuthedResult> => {
    const stored = (await load())?.access;
    // A late 401 for a token that a refresh already replaced: use the new one, no second rotation.
    if (stored !== undefined && stored !== used) {
      return stored;
    }
    const refreshed = await refresh();
    if (refreshed === "ended") {
      return { kind: "signed_out" };
    }
    if (refreshed === "unreachable") {
      return { kind: "network" };
    }
    const fresh = (await load())?.access;
    // Stryker disable next-line ConditionalExpression,ObjectLiteral,StringLiteral: unreachable: a refresh that answered "refreshed" has just stored the pair
    return fresh ?? { kind: "signed_out" };
  };

  return {
    // Two different items, so the old account's are dropped while the new pair is written.
    start: async (body) => {
      if (!isIssued(body)) {
        return false;
      }
      signIns += 1;
      await Promise.all([dropAccountItems(), save(body)]);
      return true;
    },
    signedIn: async () => (await load()) !== undefined,
    request: async (request) => {
      const mine = signIns;
      const token = await access();
      if (token === undefined || mine !== signIns) {
        return { kind: "signed_out" };
      }
      const first = await deps.client.request({ ...request, accessToken: token });
      if (first.kind !== "error" || first.status !== 401) {
        return announceHold(held, first);
      }
      // Once only: a second 401 is the answer, never a loop.
      const next = await renewed(token);
      if (mine !== signIns) {
        return { kind: "signed_out" };
      }
      return typeof next === "string"
        ? announceHold(held, await deps.client.request({ ...request, accessToken: next }))
        : next;
    },
    signOut: () =>
      (leaving ??= leave().finally(() => {
        leaving = undefined;
      })),
    onEnded: ended.subscribe,
    onLegalHold: held.subscribe,
  };
}
