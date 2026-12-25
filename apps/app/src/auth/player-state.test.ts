import { afterEach, describe, expect, it, vi } from "vitest";
import type { ApiResult, Client } from "#src/api/client.ts";
import { createSession, type SecretStorage } from "#src/api/session.ts";
import { RELEASE_WAIT_MS, createPlayerLoader, type PlayerState } from "#src/auth/player-state.ts";

const ok = (body: unknown = {}): ApiResult => ({
  kind: "ok",
  status: 200,
  body,
  headers: new Headers(),
});
const failed = (status: number): ApiResult => ({
  kind: "error",
  status,
  code: "failed",
  message: null,
  details: {},
  headers: new Headers(),
});
const profile = (id: string) => ({
  id,
  username: id,
  avatar: "falcon",
  legal: { toAccept: [], guidelinesAccepted: true },
  identifiers: { phone: null, email: `${id}@masked` },
  equipment: {
    character: null,
    title: null,
    frame: {
      id: `${id}-private-frame`,
      kind: "frame",
      name: { ar: "إطار", en: "Frame" },
      visualKey: "frame-2",
    },
  },
});
const idle = async () => undefined;
/** What every screen gets while the first profile is on its way. */
const WAITING: PlayerState = { status: "signed_in", me: undefined, waiting: true };
const issued = (id: string) => ({
  accessToken: `access-${id}`,
  refreshToken: `refresh-${id}`,
  expiresInSeconds: 3600,
});
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

/** Real session logic, deferred transport: responses arrive only when each test permits them. */
function fixture() {
  const data = new Map<string, string>();
  const storage: SecretStorage = {
    get: async (key) => data.get(key) ?? null,
    set: async (key, value) => {
      data.set(key, value);
    },
    delete: async (key) => {
      data.delete(key);
    },
  };
  const queue: Array<ReturnType<typeof pending>> = [];
  const logout = deferred<ApiResult>();
  let holdLogout = false;
  const client: Client = {
    request: async (request) => {
      if (request.path === "/v1/me") {
        const next = queue.shift();
        if (next === undefined) throw new Error("Missing profile response");
        next.started.resolve(request.accessToken);
        return next.response.promise;
      }
      if (request.path === "/v1/auth/logout") return holdLogout ? logout.promise : ok();
      if (request.path === "/v1/quests/q/complete") {
        return { ...failed(403), code: "legal_acceptance_required" };
      }
      return failed(401);
    },
  };
  function pending() {
    return { started: deferred<string | undefined>(), response: deferred<ApiResult>() };
  }
  const session = createSession({ client, storage, now: () => 0 });
  const states: PlayerState[] = [];
  const clear = vi.fn(async () => undefined);
  const loader = createPlayerLoader(session, (state) => states.push(state), { clear, claim: idle });
  const stop = loader.watch();
  return {
    session,
    loader,
    states,
    clear,
    stop,
    logout,
    holdLogout: () => {
      holdLogout = true;
    },
    next: () => {
      const next = pending();
      queue.push(next);
      return next;
    },
  };
}

const RENAMED = { username: "renamed" };
const renamed = (id: string) => ({ ...profile(id), ...RENAMED });

/** A player whose profile is on screen. */
async function signedInAs(id: string) {
  const f = fixture();
  await f.session.start(issued(id));
  f.next().response.resolve(ok(profile(id)));
  await f.loader.reload();
  return f;
}

/** Loads account A's profile with this `dailyStreak` in the answer and gives what the state holds. */
async function dailyStreakOfProfile(dailyStreak: unknown) {
  const f = fixture();
  await f.session.start(issued("A"));
  const response = f.next();
  const loading = f.loader.reload();
  await response.started.promise;
  response.response.resolve(ok({ ...profile("A"), dailyStreak }));
  await loading;
  const state = f.states.at(-1);
  return state?.status === "signed_in" ? state.me?.dailyStreak : "no profile";
}

describe("the provider's account-bound profile loader", () => {
  it("cannot restore an account's private profile after sign-out completes", async () => {
    const f = fixture();
    await f.session.start(issued("A"));
    const old = f.next();
    const loading = f.loader.reload();
    expect(await old.started.promise).toBe("access-A");
    await f.loader.signOut();
    expect(f.states.at(-1)).toEqual({ status: "signed_out", ended: false });
    old.response.resolve(ok(profile("A")));
    await loading;
    expect(f.states).toEqual([
      WAITING,
      { status: "loading" },
      { status: "signed_out", ended: false },
    ]);
    expect(f.clear).toHaveBeenCalledOnce();
  });

  it("clears private data immediately and ignores reloads while logout is pending", async () => {
    const f = fixture();
    await f.session.start(issued("A"));
    const old = f.next();
    const loading = f.loader.reload();
    await old.started.promise;
    f.holdLogout();
    const signingOut = f.loader.signOut();
    await f.loader.reload();
    old.response.resolve(ok(profile("A")));
    await loading;
    expect(f.states).toEqual([WAITING, { status: "loading" }]);
    f.logout.resolve(ok());
    await signingOut;
    expect(f.states.at(-1)).toEqual({ status: "signed_out", ended: false });
  });

  it("reads the daily streak of the profile, and null while it is off or malformed (T-405b)", async () => {
    const streak = { days: 5, today: true, next: { days: 7, xp: 100 } };
    expect(await dailyStreakOfProfile(streak)).toEqual(streak);
    expect(await dailyStreakOfProfile(null)).toBeNull();
    expect(await dailyStreakOfProfile({ days: "5" })).toBeNull();
    expect(await dailyStreakOfProfile(undefined)).toBeNull();
  });

  it.each([ok(profile("A")), { kind: "network" } as const, failed(500), ok(null)])(
    "keeps account B when account A's earlier response arrives: %j",
    async (late) => {
      const f = fixture();
      await f.session.start(issued("A"));
      const old = f.next();
      const first = f.loader.reload();
      await old.started.promise;
      await f.session.start(issued("B"));
      const replacement = f.next();
      const second = f.loader.reload();
      expect(await replacement.started.promise).toBe("access-B");
      replacement.response.resolve(ok(profile("B")));
      await second;
      expect(f.states.at(-1)).toMatchObject({
        status: "signed_in",
        me: {
          id: "B",
          equipment: { frame: { id: "B-private-frame" } },
        },
      });
      const accepted = f.states.at(-1);
      old.response.resolve(late);
      await first;
      expect(f.states).toEqual([WAITING, accepted]);
    },
  );

  it("cannot restore private data after a forced session end", async () => {
    const f = fixture();
    await f.session.start(issued("A"));
    const old = f.next();
    const loading = f.loader.reload();
    await old.started.promise;
    await f.session.request({ method: "GET", path: "/v1/ended" });
    expect(f.states.at(-1)).toEqual({ status: "signed_out", ended: true });
    old.response.resolve(ok(profile("A")));
    await loading;
    expect(f.states).toEqual([WAITING, { status: "signed_out", ended: true }]);
    expect(f.clear).toHaveBeenCalledOnce();
  });

  it("reloads the profile when a write is held for a new legal version, so the acceptance gate shows", async () => {
    const f = fixture();
    await f.session.start(issued("A"));
    const reloaded = f.next();
    await f.session.request({ method: "POST", path: "/v1/quests/q/complete" });
    await reloaded.started.promise;
    reloaded.response.resolve(
      ok({ ...profile("A"), legal: { toAccept: ["terms_of_use"], guidelinesAccepted: true } }),
    );
    await vi.waitFor(() => {
      const state = f.states.at(-1);
      expect(state?.status === "signed_in" && state.me?.legal.toAccept).toEqual(["terms_of_use"]);
    });
  });

  it("reads the profile again when the connection returns, but never throws away its first read", async () => {
    const f = fixture();
    await f.session.start(issued("A"));
    const first = f.next();
    const loading = f.loader.reload();
    await first.started.promise;
    f.loader.comeBack();
    first.response.resolve({ kind: "network" });
    await loading;
    expect(f.states.at(-1)).toEqual({ status: "signed_in", me: undefined });
    const second = f.next();
    f.loader.comeBack();
    await second.started.promise;
    second.response.resolve(ok(profile("A")));
    await vi.waitFor(() => {
      expect(f.states.at(-1)).toMatchObject({ status: "signed_in", me: { id: "A" } });
    });
  });

  it("sees no older profile after the one that the answer to a change holds", async () => {
    const f = await signedInAs("A");
    const older = f.next();
    const reading = f.loader.reload();
    await older.started.promise;
    const sent = f.next();
    const changing = f.loader.change(RENAMED);
    await sent.started.promise;
    sent.response.resolve(ok(renamed("A")));
    expect(await changing).toEqual({ answer: ok(renamed("A")), settled: true });
    older.response.resolve(ok(profile("A")));
    await reading;
    expect(f.states.at(-1)).toMatchObject({ status: "signed_in", me: RENAMED });
    expect(f.loader.known()).toMatchObject(RENAMED);
  });

  it("reads the profile once more when it was read since the change was sent: that may know more", async () => {
    const f = await signedInAs("A");
    const sent = f.next();
    const changing = f.loader.change(RENAMED);
    await sent.started.promise;
    const read = f.next();
    const reading = f.loader.reload();
    await read.started.promise;
    const last = f.next();
    sent.response.resolve(ok(renamed("A")));
    await last.started.promise;
    // Nobody can say whether this one was written before the change or after it.
    read.response.resolve(ok(profile("A")));
    await reading;
    const now = { ...renamed("A"), notifications: { unread: 7 } };
    last.response.resolve(ok(now));
    expect(await changing).toMatchObject({ settled: true });
    expect(f.loader.known()).toMatchObject({ ...RENAMED, notifications: { unread: 7 } });
  });

  it.each([{ kind: "network" } as const, failed(503), ok(null)])(
    "reads what came of a change whose answer says nothing of the profile: %j",
    async (answer) => {
      const f = await signedInAs("A");
      const [sent, read] = [f.next(), f.next()];
      const changing = f.loader.change(RENAMED);
      sent.response.resolve(answer);
      await read.started.promise;
      read.response.resolve(ok(renamed("A")));
      expect(await changing).toEqual({ answer, settled: true });
      expect(f.loader.known()).toMatchObject(RENAMED);
    },
  );

  it("does not know what came of it while it cannot be read either, and knows it after a no", async () => {
    const f = await signedInAs("A");
    const before = f.loader.known();
    for (const one of [f.next(), f.next()]) one.response.resolve({ kind: "network" });
    expect(await f.loader.change(RENAMED)).toMatchObject({ settled: false });
    f.next().response.resolve(failed(409));
    expect(await f.loader.change(RENAMED)).toMatchObject({ settled: true });
    expect(f.loader.known()).toBe(before);
  });

  it.each([ok(renamed("A")), { kind: "network" } as const])(
    "leaves whoever has signed in since alone: %j",
    async (answer) => {
      const f = await signedInAs("A");
      const sent = f.next();
      const changing = f.loader.change(RENAMED);
      await sent.started.promise;
      await f.loader.signOut();
      expect(f.loader.known()).toBeUndefined();
      await f.session.start(issued("B"));
      f.next().response.resolve(ok(profile("B")));
      await f.loader.arrive();
      const shown = f.states.length;
      sent.response.resolve(answer);
      expect(await changing).toMatchObject({ settled: false });
      expect(f.states).toHaveLength(shown);
      expect(f.loader.known()).toMatchObject({ id: "B", username: "B" });
    },
  );

  it("asks for nothing on a return when nobody is signed in", async () => {
    const f = fixture();
    const loading = f.loader.reload();
    await loading;
    f.loader.comeBack();
    expect(f.states).toEqual([{ status: "signed_out", ended: false }]);
  });

  it("invalidates an outstanding load when the provider unmounts", async () => {
    const f = fixture();
    await f.session.start(issued("A"));
    const old = f.next();
    const loading = f.loader.reload();
    await old.started.promise;
    f.stop();
    old.response.resolve(ok(profile("A")));
    await loading;
    await f.loader.reload();
    expect(f.states).toEqual([WAITING]);
  });

  it("ignores an obsolete signed-in check before it can issue a request", async () => {
    const f = fixture();
    const signedIn = deferred<boolean>();
    const session = { ...f.session, signedIn: () => signedIn.promise };
    const states: PlayerState[] = [];
    const things = { clear: f.clear, claim: idle };
    const loader = createPlayerLoader(session, (state) => states.push(state), things);
    loader.watch();
    const loading = loader.reload();
    await loader.signOut();
    signedIn.resolve(true);
    await loading;
    expect(states.at(-1)).toEqual({ status: "signed_out", ended: false });
  });
});

/** A session that records the order of its calls; `release` runs between the loading state and the logout. */
function ordered(release: () => Promise<unknown>) {
  const calls: string[] = [];
  const states: PlayerState[] = [];
  const session = {
    signedIn: async () => true,
    request: async () => ok(),
    signOut: async () => {
      calls.push("logout");
      return true;
    },
    onEnded: () => () => undefined,
    onLegalHold: () => () => undefined,
  };
  const loader = createPlayerLoader(
    session,
    (state) => states.push(state),
    {
      clear: async () => {
        calls.push("clear");
      },
      claim: idle,
    },
    async () => {
      calls.push("release");
      return release();
    },
  );
  return { loader, calls, states };
}

describe("the device release before sign-out (T-501c)", () => {
  it("removes the device first, then signs out and clears the player's keys", async () => {
    const f = ordered(async () => true);
    await f.loader.signOut();
    expect(f.calls).toEqual(["release", "logout", "clear"]);
    expect(f.states.at(-1)).toEqual({ status: "signed_out", ended: false });
  });

  it("signs out all the same when the release fails", async () => {
    const f = ordered(() => Promise.reject(new Error("offline")));
    await f.loader.signOut();
    expect(f.calls).toEqual(["release", "logout", "clear"]);
    expect(f.states.at(-1)).toEqual({ status: "signed_out", ended: false });
  });

  describe("a release that hangs", () => {
    afterEach(() => vi.useRealTimers());

    it("holds sign-out for 3 seconds at most, then signs out while the call goes on", async () => {
      vi.useFakeTimers();
      const f = ordered(() => new Promise(() => undefined));
      let finished = false;
      const signingOut = f.loader.signOut().then(() => {
        finished = true;
      });
      await vi.advanceTimersByTimeAsync(RELEASE_WAIT_MS - 1);
      expect(finished).toBe(false);
      expect(f.calls).toEqual(["release"]);
      await vi.advanceTimersByTimeAsync(1);
      await signingOut;
      expect(f.calls).toEqual(["release", "logout", "clear"]);
      expect(f.states.at(-1)).toEqual({ status: "signed_out", ended: false });
    });

    it("leaves no timer behind when the release is quick", async () => {
      vi.useFakeTimers();
      const f = ordered(async () => true);
      await f.loader.signOut();
      expect(vi.getTimerCount()).toBe(0);
    });
  });

  it("keeps the notification count the profile carries", async () => {
    const f = fixture();
    await f.session.start(issued("A"));
    const response = f.next();
    const loading = f.loader.reload();
    await response.started.promise;
    response.response.resolve(ok({ ...profile("A"), notifications: { unread: 7 } }));
    await loading;
    const state = f.states.at(-1);
    expect(state?.status === "signed_in" ? state.me?.notifications : "no profile").toEqual({
      unread: 7,
    });
  });
});
