import { describe, expect, it } from "vitest";
import type { ApiRequest } from "#src/api/client.ts";
import type { AuthedResult } from "#src/api/session.ts";
import { createPlayerLoader, type PlayerState } from "#src/auth/player-state.ts";

const ok = (body: unknown): AuthedResult => ({
  kind: "ok",
  status: 200,
  body,
  headers: new Headers(),
});
const profile = (id: string) => ({
  id,
  username: id,
  avatar: "falcon",
  legal: { toAccept: [], guidelinesAccepted: true },
  identifiers: { phone: null, email: null },
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

/** Lets every pending microtask run. */
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

/** A listener set's subscribe, which gives back the unsubscribe. */
const subscribe = (set: Set<() => void>) => (listener: () => void) => {
  set.add(listener);
  return () => {
    set.delete(listener);
  };
};

/**
 * A session the test drives by hand: each profile request waits for the test's answer, the sign-in check and the
 * logout can be held, and the ended and legal-hold listeners are kept so the test can call them.
 */
function fakeSession() {
  const requests: Array<{
    request: Omit<ApiRequest, "accessToken">;
    answer: ReturnType<typeof deferred<AuthedResult>>;
  }> = [];
  const ended = new Set<() => void>();
  const holds = new Set<() => void>();
  const control = {
    signedIn: (): Promise<boolean> => Promise.resolve(true),
    logout: (): Promise<boolean> => Promise.resolve(true),
    logouts: 0,
    checks: 0,
  };
  const session = {
    signedIn: () => {
      control.checks += 1;
      return control.signedIn();
    },
    request: (request: Omit<ApiRequest, "accessToken">) => {
      const answer = deferred<AuthedResult>();
      requests.push({ request, answer });
      return answer.promise;
    },
    signOut: () => {
      control.logouts += 1;
      return control.logout();
    },
    onEnded: subscribe(ended),
    onLegalHold: subscribe(holds),
  };
  const states: PlayerState[] = [];
  const claims: string[] = [];
  let clears = 0;
  let releases = 0;
  const loader = createPlayerLoader(
    session,
    (state) => states.push(state),
    {
      clear: async () => {
        clears += 1;
      },
      claim: async (playerId) => {
        claims.push(playerId);
      },
    },
    async () => {
      releases += 1;
    },
  );
  return {
    loader,
    states,
    requests,
    control,
    claims,
    clears: () => clears,
    releases: () => releases,
    end: () => [...ended].forEach((listener) => listener()),
    hold: () => [...holds].forEach((listener) => listener()),
    answer: (index: number, result: AuthedResult) => requests[index]?.answer.resolve(result),
  };
}

/** A player signed in with this profile on screen (none: it is still on its way), and a logout that fails. */
async function withFailingLogout(shown?: AuthedResult) {
  const f = fakeSession();
  f.loader.watch();
  f.control.logout = async () => false;
  const loading = f.loader.reload();
  await flush();
  if (shown !== undefined) {
    f.answer(0, shown);
    await loading;
  }
  return f;
}

/** One word per state: whose profile it is, `waiting` for the first one, `no profile` when it could not be read. */
const signedInAs = (state: PlayerState | undefined) => {
  if (state?.status !== "signed_in") return state?.status;
  return state.waiting === true ? "waiting" : (state.me?.id ?? "no profile");
};

describe("the profile loader's answers", () => {
  it("is signed out, not ended, when nobody is signed in: asks the API nothing and keeps nobody's things", async () => {
    const f = fakeSession();
    f.loader.watch();
    f.control.signedIn = async () => false;
    await f.loader.reload();
    expect(f.states).toEqual([{ status: "signed_out", ended: false }]);
    expect(f.requests).toEqual([]);
    expect(f.clears()).toBe(1);
  });

  it("reads the profile with a GET of /v1/me", async () => {
    const f = fakeSession();
    f.loader.watch();
    const loading = f.loader.reload();
    await flush();
    expect(f.requests.map((entry) => entry.request)).toEqual([{ method: "GET", path: "/v1/me" }]);
    f.answer(0, ok(profile("A")));
    await loading;
    expect(f.states.map(signedInAs)).toEqual(["waiting", "A"]);
    expect(f.claims).toEqual(["A"]);
  });

  it("opens the screens before the profile is there, and says when it could not be read", async () => {
    const f = fakeSession();
    f.loader.watch();
    const loading = f.loader.reload();
    await flush();
    expect(f.states).toEqual([{ status: "signed_in", me: undefined, waiting: true }]);
    f.answer(0, { kind: "network" });
    await loading;
    expect(f.states.at(-1)).toEqual({ status: "signed_in", me: undefined });
    expect(f.claims).toEqual([]);
  });

  it("keeps the profile on screen while it is read again, and when that read fails", async () => {
    const f = fakeSession();
    f.loader.watch();
    const loading = f.loader.reload();
    await flush();
    f.answer(0, ok(profile("A")));
    await loading;
    const again = f.loader.reload();
    await flush();
    expect(f.states.map(signedInAs)).toEqual(["waiting", "A"]);
    f.answer(1, { kind: "network" });
    await again;
    expect(f.states.map(signedInAs)).toEqual(["waiting", "A", "A"]);
  });

  it("shows the session ended when the profile request finds the player signed out", async () => {
    const f = fakeSession();
    f.loader.watch();
    const loading = f.loader.reload();
    await flush();
    f.answer(0, { kind: "signed_out" });
    await loading;
    expect(f.states.map(signedInAs)).toEqual(["waiting", "signed_out"]);
    expect(f.states.at(-1)).toEqual({ status: "signed_out", ended: true });
    expect(f.clears()).toBe(1);
  });

  it("publishes nothing for a signed-in check that answers after the provider unmounted", async () => {
    const f = fakeSession();
    const stop = f.loader.watch();
    const check = deferred<boolean>();
    f.control.signedIn = () => check.promise;
    const loading = f.loader.reload();
    stop();
    check.resolve(false);
    await loading;
    expect(f.states).toEqual([]);
  });
});

describe("an earlier account's late profile (generation guards)", () => {
  it("stays stale after a sign-out and the next sign-in's reload", async () => {
    const f = fakeSession();
    f.loader.watch();
    const first = f.loader.reload();
    await flush();
    await f.loader.signOut();
    const second = f.loader.reload();
    await flush();
    f.answer(1, ok(profile("B")));
    await second;
    f.answer(0, ok(profile("A")));
    await first;
    expect(f.states.map(signedInAs)).toEqual(["waiting", "loading", "signed_out", "waiting", "B"]);
  });

  it("stays stale after a forced session end and the next reload", async () => {
    const f = fakeSession();
    f.loader.watch();
    const first = f.loader.reload();
    await flush();
    f.end();
    const second = f.loader.reload();
    await flush();
    f.answer(1, ok(profile("B")));
    await second;
    f.answer(0, ok(profile("A")));
    await first;
    expect(f.states.map(signedInAs)).toEqual(["waiting", "signed_out", "waiting", "B"]);
    expect(f.clears()).toBe(1);
  });

  it("stays stale after the provider unmounts and mounts again", async () => {
    const f = fakeSession();
    const stop = f.loader.watch();
    const first = f.loader.reload();
    await flush();
    stop();
    f.loader.watch();
    const second = f.loader.reload();
    await flush();
    f.answer(1, ok(profile("B")));
    await second;
    f.answer(0, ok(profile("A")));
    await first;
    expect(f.states.map(signedInAs)).toEqual(["waiting", "waiting", "B"]);
  });

  it("is gone once another person signs in without a sign-out in between, even when their own cannot be read", async () => {
    const f = fakeSession();
    f.loader.watch();
    const first = f.loader.reload();
    await flush();
    f.answer(0, ok(profile("A")));
    await first;
    const old = f.loader.reload();
    await flush();
    const arriving = f.loader.arrive();
    f.answer(1, ok(profile("A")));
    await old;
    await flush();
    expect(f.clears()).toBe(1);
    f.answer(2, { kind: "network" });
    await arriving;
    expect(f.states.map(signedInAs)).toEqual(["waiting", "A", "waiting", "no profile"]);
  });

  it("keeps a forced end on screen when the sign-out under way finishes after it", async () => {
    const f = fakeSession();
    f.loader.watch();
    const logout = deferred<boolean>();
    f.control.logout = () => logout.promise;
    const signingOut = f.loader.signOut();
    await flush();
    f.end();
    logout.resolve(true);
    await signingOut;
    expect(f.states).toEqual([{ status: "loading" }, { status: "signed_out", ended: true }]);
  });
});

describe("the loader's listeners and sign-out", () => {
  it("hears no session end once the provider unmounts", () => {
    const f = fakeSession();
    const stop = f.loader.watch();
    stop();
    f.end();
    expect(f.states).toEqual([]);
    expect(f.clears()).toBe(0);
  });

  it("reloads once for a legal hold after a remount, not once per mount", async () => {
    const f = fakeSession();
    const stop = f.loader.watch();
    stop();
    f.loader.watch();
    f.hold();
    await flush();
    expect([f.control.checks, f.requests.length]).toEqual([1, 1]);
  });

  it("does nothing for a sign-out after the provider unmounted", async () => {
    const f = fakeSession();
    const stop = f.loader.watch();
    stop();
    expect(await f.loader.signOut()).toBe(false);
    expect([f.states, f.releases(), f.control.logouts, f.clears()]).toEqual([[], 0, 0, 0]);
  });

  it("runs one sign-out for a second tap while the first is under way", async () => {
    const f = fakeSession();
    f.loader.watch();
    const logout = deferred<boolean>();
    f.control.logout = () => logout.promise;
    const both = Promise.all([f.loader.signOut(), f.loader.signOut()]);
    logout.resolve(true);
    expect(await both).toEqual([true, true]);
    expect([f.releases(), f.control.logouts, f.clears()]).toEqual([1, 1, 1]);
  });

  it("keeps the player signed in when a sign-out did not go through, and reads the profile again", async () => {
    const f = await withFailingLogout(ok(profile("A")));
    expect(await f.loader.signOut()).toBe(false);
    expect(f.states.map(signedInAs)).toEqual(["waiting", "A", "loading", "A"]);
    expect(f.clears()).toBe(0);
    await flush();
    f.answer(1, { kind: "network" });
    await flush();
    expect(f.states.map(signedInAs)).toEqual(["waiting", "A", "loading", "A", "A"]);
    f.control.logout = async () => true;
    expect(await f.loader.signOut()).toBe(true);
    expect(f.states.at(-1)).toEqual({ status: "signed_out", ended: false });
    expect(f.clears()).toBe(1);
  });

  it("does not wait for ever for a first profile that a failed sign-out cut off", async () => {
    const f = await withFailingLogout();
    expect(await f.loader.signOut()).toBe(false);
    await flush();
    f.answer(1, ok(profile("A")));
    await flush();
    expect(f.states.map(signedInAs)).toEqual(["waiting", "loading", "waiting", "A"]);
  });

  it("keeps nothing of an account that was deleted, whatever the logout answered", async () => {
    const f = await withFailingLogout(ok(profile("A")));
    expect(await f.loader.signOut(true)).toBe(true);
    expect(f.states.at(-1)).toEqual({ status: "signed_out", ended: false });
    expect(f.clears()).toBe(1);
  });

  it("answers a secure store that fails during a sign-out like one that did not go through", async () => {
    const f = await withFailingLogout(ok(profile("A")));
    f.control.logout = () => Promise.reject(new Error("the store cannot delete"));
    expect(await f.loader.signOut()).toBe(false);
    expect(f.states.map(signedInAs)).toEqual(["waiting", "A", "loading", "A"]);
    expect(f.clears()).toBe(0);
    expect(await f.loader.signOut(true)).toBe(true);
    expect(f.states.at(-1)).toEqual({ status: "signed_out", ended: false });
    expect(f.clears()).toBe(1);
  });

  it("loads the next account's profile once a sign-out is over", async () => {
    const f = fakeSession();
    f.loader.watch();
    await f.loader.signOut();
    const loading = f.loader.reload();
    await flush();
    f.answer(0, ok(profile("B")));
    await loading;
    expect(f.states.map(signedInAs)).toEqual(["loading", "signed_out", "waiting", "B"]);
  });
});
