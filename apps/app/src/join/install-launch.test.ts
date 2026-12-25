import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Effect = () => void | (() => void);
type AppSession = typeof import("#src/api/app-session.ts");
const phone = vi.hoisted(() => ({
  os: "android",
  status: "signed_out",
  saved: new Map<string, string>(),
  session: undefined as AppSession | undefined,
  focus: undefined as Effect | undefined,
  incoming: undefined as ((event: { url: string }) => void) | undefined,
  replace: vi.fn(),
  initial: vi.fn<() => Promise<string | null>>(),
  read: vi.fn<() => Promise<string | null>>(),
}));

vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: async (key: string) => phone.saved.get(key) ?? null,
    setItem: async (key: string, value: string) => {
      phone.saved.set(key, value);
    },
  },
}));
vi.mock("expo-constants", () => ({ default: {} }));
vi.mock("expo-secure-store", () => ({ deleteItemAsync: vi.fn() }));
// Reload only the install and session state between simulated installs, keeping the screen module.
vi.mock("#src/api/app-session.ts", () => ({
  get api() {
    return phone.session?.api;
  },
  get keyValueStore() {
    return phone.session?.keyValueStore;
  },
  takeFirstOpen: () => phone.session?.takeFirstOpen(),
}));
vi.mock("react", () => ({ useCallback: (callback: Effect) => callback }));
vi.mock("expo-router", () => ({
  router: { replace: phone.replace },
  useFocusEffect: (effect: Effect) => {
    phone.focus = effect;
  },
}));
vi.mock("react-native", () => ({
  Platform: {
    get OS() {
      return phone.os;
    },
  },
  Linking: {
    getInitialURL: phone.initial,
    addEventListener: (_kind: string, listener: typeof phone.incoming) => {
      phone.incoming = listener;
      return {
        remove: () => {
          phone.incoming = undefined;
        },
      };
    },
  },
}));
vi.mock("#src/platform/play-install.ts", () => ({ playInstallReferrer: phone.read }));
vi.mock("#src/auth/player.tsx", () => ({ usePlayer: () => ({ state: { status: phone.status } }) }));
vi.mock("#src/onboarding/FirstLight.tsx", () => ({ FirstLight: "FirstLight" }));

const { default: LaunchScreen } = await import(join(import.meta.dirname, "../../app/index.tsx"));

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal("__DEV__", true);
  vi.useFakeTimers();
  phone.os = "android";
  phone.status = "signed_out";
  phone.saved.clear();
  phone.initial.mockReset().mockResolvedValue(null);
  phone.read.mockReset().mockResolvedValue("join=AB12");
  phone.replace.mockReset();
  phone.incoming = undefined;
  phone.focus = undefined;
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Run the real install check and launch screen, with the navigation focus lifecycle driven by hand. */
async function load() {
  phone.session = await vi.importActual<AppSession>("#src/api/app-session.ts");
  const { api, deviceId } = phone.session;
  const request = vi.spyOn(api.session, "request").mockResolvedValue({ kind: "network" });
  await Promise.all([deviceId(), deviceId()]);
  LaunchScreen();
  const effect = phone.focus;
  if (!effect) throw Error("Launch screen did not register a focus effect.");
  const focus = () => effect() ?? (() => {});
  return { focus, request };
}

describe("first Android launch", () => {
  it("waits for the player before consuming the install", async () => {
    phone.status = "loading";
    const { focus } = await load();
    focus();
    await vi.advanceTimersByTimeAsync(1000);
    expect(phone.read).not.toHaveBeenCalled();
    expect(phone.replace).not.toHaveBeenCalled();
    phone.status = "signed_out";
    LaunchScreen();
    phone.focus?.();
    await vi.advanceTimersByTimeAsync(0);
    expect(phone.replace).toHaveBeenCalledExactlyOnceWith("/join/AB12?via=link");
  });

  it("survives Strict Mode and opens only the card, once, without an API call or storing the code", async () => {
    const { focus, request } = await load();
    const cleanup = focus();
    cleanup();
    const blur = focus();
    await vi.advanceTimersByTimeAsync(0);
    expect(phone.replace).toHaveBeenCalledExactlyOnceWith("/join/AB12?via=link");
    expect(request).not.toHaveBeenCalled();
    expect([...phone.saved.keys()]).toEqual(["questify.install"]);
    expect(phone.saved.get("questify.install")).toMatch(/^[a-f0-9-]{36}$/);
    blur();
    focus();
    await vi.advanceTimersByTimeAsync(0);
    expect(phone.read).toHaveBeenCalledOnce();
    expect(phone.replace).toHaveBeenLastCalledWith("/intro");
  });

  it.each([
    ["android", "signed_out", "fresh", true, "/intro"],
    ["android", "signed_out", "language", false, "/intro"],
    ["android", "signed_out", "seen", false, "/home"],
    ["android", "signed_in", "fresh", false, "/intro"],
    ["android", "signed_in", "seen", true, "/home"],
    ["ios", "signed_out", "fresh", false, "/intro"],
    ["web", "signed_out", "fresh", false, "/intro"],
  ] as const)(
    "skips Play on %s, %s, intro %s, existing install %s",
    async (os, status, intro, known, destination) => {
      phone.os = os;
      phone.status = status;
      if (known) phone.saved.set("questify.install", "already-installed");
      if (intro !== "fresh") phone.saved.set("questify.intro", intro);
      const { focus } = await load();
      focus();
      await vi.advanceTimersByTimeAsync(0);
      expect(phone.initial).not.toHaveBeenCalled();
      expect(phone.read).not.toHaveBeenCalled();
      expect(phone.replace).toHaveBeenCalledExactlyOnceWith(destination);
    },
  );

  it("leaves an explicit cold-start link to the router, including when returning from that card", async () => {
    phone.initial.mockResolvedValue("https://questify.nafes.com/en/e/NEXT");
    const { focus } = await load();
    focus();
    await vi.advanceTimersByTimeAsync(0);
    expect(phone.read).not.toHaveBeenCalled();
    expect(phone.replace).toHaveBeenCalledExactlyOnceWith("/intro");
  });

  it.each(["blur", "link", "timeout"])(
    "drops Play's late response following %s",
    async (reason) => {
      let reply!: (value: string) => void;
      phone.read.mockReturnValue(
        new Promise((resolve) => {
          reply = resolve;
        }),
      );
      const { focus } = await load();
      const blur = focus();
      await vi.advanceTimersByTimeAsync(0);
      expect(phone.read).toHaveBeenCalledOnce();
      if (reason === "blur") blur();
      if (reason === "link") phone.incoming?.({ url: "https://questify.nafes.com/ar/e/NEXT" });
      await vi.advanceTimersByTimeAsync(1000);
      reply("join=ABCD");
      await vi.advanceTimersByTimeAsync(0);
      expect(phone.replace.mock.calls).toEqual(reason === "timeout" ? [["/intro"]] : []);
      expect(phone.incoming).toBeUndefined();
      expect(vi.getTimerCount()).toBe(0);
    },
  );

  it("bounds the initial URL check too and never starts Play after the deadline", async () => {
    let reply!: (value: null) => void;
    phone.initial.mockReturnValue(
      new Promise((resolve) => {
        reply = resolve;
      }),
    );
    const { focus } = await load();
    focus();
    await vi.advanceTimersByTimeAsync(1000);
    reply(null);
    await vi.advanceTimersByTimeAsync(0);
    expect(phone.replace).toHaveBeenCalledExactlyOnceWith("/intro");
    expect(phone.read).not.toHaveBeenCalled();
  });

  it("spends at most one second across both native reads", async () => {
    phone.initial.mockImplementation(
      () => new Promise((resolve) => setTimeout(resolve, 750, null)),
    );
    phone.read.mockImplementation(
      () => new Promise((resolve) => setTimeout(resolve, 500, "join=ABCD")),
    );
    const { focus } = await load();
    focus();
    await vi.advanceTimersByTimeAsync(999);
    expect(phone.read).toHaveBeenCalledOnce();
    expect(phone.replace).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(phone.replace).toHaveBeenCalledExactlyOnceWith("/intro");
    await vi.advanceTimersByTimeAsync(250);
    expect(phone.replace).toHaveBeenCalledOnce();
  });

  it.each(["missing", "malformed", "throw", "reject"])(
    "falls back to the intro on %s",
    async (reason) => {
      if (reason === "missing") phone.read.mockResolvedValue(null);
      if (reason === "malformed") phone.read.mockResolvedValue("join=ABCD&via=qr");
      if (reason === "throw")
        phone.read.mockImplementation(() => {
          throw Error("missing");
        });
      if (reason === "reject") phone.read.mockRejectedValue(Error("unavailable"));
      const { focus } = await load();
      focus();
      await vi.advanceTimersByTimeAsync(0);
      expect(phone.replace).toHaveBeenCalledExactlyOnceWith("/intro");
      expect(phone.incoming).toBeUndefined();
      expect(vi.getTimerCount()).toBe(0);
    },
  );
});

/** The phone of a player who has seen the intro and opened an event before, whose Home it keeps. */
const returning = async (event: Readonly<Record<string, unknown>> | null) => {
  phone.status = "signed_in";
  phone.saved.set("questify.install", "already-installed");
  phone.saved.set("questify.intro", "seen");
  if (event !== null) {
    const body = {
      event: {
        id: "kept",
        name: { ar: null, en: "Kept" },
        venue: { ar: null, en: null },
        startsAt: new Date(Date.now() - 60_000).toISOString(),
        endsAt: new Date(Date.now() + 60_000).toISOString(),
        timezone: "Asia/Riyadh",
        statusNow: "live",
        ...event,
      },
      standing: { status: "active", score: 0, balance: 0, questsDone: 0, questsTotal: 0 },
      upNext: null,
      rankingOn: true,
    };
    phone.saved.set("questify.homes", JSON.stringify({ kept: { at: 1, body } }));
  }
  return load();
};
const listed = {
  id: "other",
  joinCode: "AB12",
  name: { ar: null, en: "Other" },
  statusNow: "live",
  status: "active",
};
const answered = (events: readonly unknown[]) => ({
  kind: "ok" as const,
  status: 200,
  body: { events },
  headers: new Headers(),
});

describe("a returning player's launch", () => {
  it("opens the event this phone knows is on, and asks the server nothing first", async () => {
    const { focus, request } = await returning({});
    focus();
    await vi.advanceTimersByTimeAsync(0);
    expect(phone.replace).toHaveBeenCalledExactlyOnceWith("/event/kept");
    expect(request).not.toHaveBeenCalled();
  });

  it.each([
    ["nothing is kept", null],
    ["the kept event is over", { statusNow: "ended" }],
  ])("asks the server when %s, and opens what it says", async (_, event) => {
    const { focus, request } = await returning(event);
    request.mockResolvedValue(answered([listed]));
    focus();
    await vi.advanceTimersByTimeAsync(0);
    expect(request).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ method: "GET", path: "/v1/me/events", timeoutMs: 4_000 }),
    );
    expect(phone.replace).toHaveBeenCalledExactlyOnceWith("/event/other");
  });

  it("opens Questify home when nothing is on, or when the server cannot be reached", async () => {
    for (const answer of [answered([]), { kind: "network" as const }]) {
      phone.replace.mockReset();
      const { focus, request } = await returning(null);
      request.mockResolvedValue(answer);
      focus();
      await vi.advanceTimersByTimeAsync(0);
      expect(phone.replace).toHaveBeenCalledExactlyOnceWith("/home");
    }
  });
});
