import { beforeEach, describe, expect, it, vi } from "vitest";
import { router, screen } from "#src/testing/screen.ts";
import { runHook } from "#src/testing/run-hook.ts";
import { MESSAGES } from "@questify/shared";
import { CURRENCY_ART } from "#src/art/meaning.ts";
import type { Door, DoorAnswer, DoorCard } from "#src/join/door.ts";
import type { Consent, JoinOutcome } from "#src/join/join-api.ts";

type SignIn = Readonly<{ pathname: string; params: Readonly<Record<string, string>> }>;
const push = vi.fn<(to: SignIn) => void>();
Object.assign(router, { push });
const player = vi.hoisted(() => ({ status: "signed_in" }));
vi.mock("#src/api/app-session.ts", () => ({ api: { session: {} }, keyValueStore: {} }));
vi.mock("#src/api/use-fresh.ts", () => ({ useReturn: () => undefined }));
vi.mock("#src/auth/player.tsx", () => ({ usePlayer: () => ({ state: player }) }));
vi.mock("#src/home/home-reads.ts", () => ({ loadMyEvents: async () => ({ events: [] }) }));

const { useDoor } = await import("#src/join/use-door.ts");
const { waiting } = await import("#src/join/waiting.ts");

const WORDS = { ar: "م", en: "M" };
const NOTICE = { audience: "everyone", text: WORDS } as const;
const cardOf = (version: string): DoorCard => ({
  kind: "card",
  face: {
    id: "e1",
    name: WORDS,
    venue: null,
    statusNow: "live",
    times: null,
    banner: null,
    coin: CURRENCY_ART.coin,
  },
  card: { version, title: WORDS, receives: [WORDS, WORDS], nameNotice: NOTICE },
  rules: { fields: [], guestListOnly: false, emailDomains: [], welcomePoints: null },
  asks: false,
  more: null,
});
const JOINED: JoinOutcome = {
  kind: "joined",
  eventId: "e1",
  status: "active",
  alreadyMember: false,
  welcome: 0,
  waitlisted: false,
};

/** What a person said yes to before they signed in. */
const YES: Consent = {
  cardVersion: "0.4",
  nameNotice: undefined,
  answers: {},
  waitlist: false,
};

/** An answer that comes when the test says so. */
function later<T>() {
  let come!: (value: T) => void;
  const answer = new Promise<T>((resolve) => {
    come = resolve;
  });
  return { answer, come };
}

const read = vi.fn<() => Promise<DoorAnswer>>();
const join = vi.fn<(consent: Consent) => Promise<JoinOutcome>>();
const door = {
  kind: "code",
  place: "code:LANTERN",
  back: { code: "LANTERN", via: "qr" },
  read,
  join: (_session: unknown, consent: Consent) => join(consent),
} as unknown as Door;

const versions = () => join.mock.calls.map(([consent]) => consent.cardVersion);
/** What the server says when the card has changed: without what this event adds to it. */
const changedTo = (version: string): JoinOutcome => ({
  kind: "stale",
  card: { version, title: WORDS, receives: [WORDS], nameNotice: null },
});

beforeEach(() => {
  vi.clearAllMocks();
  player.status = "signed_in";
  screen.shown();
  read.mockResolvedValue(cardOf("0.4"));
  join.mockResolvedValue(JOINED);
});

describe("a join", () => {
  it("goes out once by a tap, with the card that was read", async () => {
    const wait = later<JoinOutcome>();
    join.mockReturnValue(wait.answer);
    const page = await runHook(() => useDoor(door));
    expect(join).not.toHaveBeenCalled();
    await page.does(() => page.now().tap());
    await page.does(() => page.now().tap());
    expect(versions()).toEqual(["0.4"]);
    await page.does(() => wait.come(JOINED));
    expect(page.now().view).toMatchObject({ kind: "card", stage: "inside" });
    await page.leaves();
  });

  it("of a guest waits for the sign-in and goes out when they are back at the card", async () => {
    player.status = "signed_out";
    const page = await runHook(() => useDoor(door));
    await page.does(() => page.now().tap());
    expect(join).not.toHaveBeenCalled();
    expect(push.mock.calls).toEqual([
      [
        {
          pathname: "/sign-in",
          params: { code: "LANTERN", via: "qr", ticket: expect.any(String) },
        },
      ],
    ]);
    await page.does(screen.covered);
    player.status = "signed_in";
    waiting.release(push.mock.calls[0]?.[0].params["ticket"]);
    await page.does(screen.shown);
    expect(versions()).toEqual(["0.4"]);
    // The page is looked at once more: nothing goes out again.
    await page.does(screen.covered);
    await page.does(screen.shown);
    expect(join).toHaveBeenCalledTimes(1);
    await page.leaves();
  });

  it("that is still on its way when its card comes keeps the button asleep", async () => {
    const card = later<DoorAnswer>();
    const wait = later<JoinOutcome>();
    read.mockReturnValue(card.answer);
    join.mockReturnValue(wait.answer);
    waiting.release(waiting.hold(door.place, YES));
    const page = await runHook(() => useDoor(door));
    await page.does(() => card.come(cardOf("0.4")));
    expect(page.now().view).toMatchObject({ kind: "card", stage: "outside" });
    expect(page.now().state.busy).toBe(true);
    await page.does(() => page.now().tap());
    expect(join.mock.calls).toEqual([[YES]]);
    await page.does(() => wait.come(JOINED));
    expect(page.now().view).toMatchObject({ kind: "card", stage: "inside" });
    await page.leaves();
  });
});

describe("a player whose session has ended", () => {
  it("signs in for the join they tapped", async () => {
    join.mockResolvedValue({ kind: "signed_out" });
    const page = await runHook(() => useDoor(door));
    await page.does(() => page.now().tap());
    expect(push).toHaveBeenCalledTimes(1);
    await page.leaves();
  });

  it("is not asked to when they have left the card meanwhile, and nothing waits for them", async () => {
    for (const goes of ["back", "on"] as const) {
      const wait = later<JoinOutcome>();
      join.mockReturnValue(wait.answer);
      screen.shown();
      const held = vi.spyOn(waiting, "hold");
      const page = await runHook(() => useDoor(door));
      await page.does(() => page.now().tap());
      await (goes === "back" ? page.leaves() : page.does(screen.covered));
      await page.does(() => wait.come({ kind: "signed_out" }));
      expect([push.mock.calls, held.mock.calls], goes).toEqual([[], []]);
      if (goes === "on") await page.leaves();
      held.mockRestore();
    }
  });
});

describe("a card that changed while the person was at it", () => {
  it("is there whole before the button wakes up, and the next tap says yes to it", async () => {
    const page = await runHook(() => useDoor(door));
    const wait = later<DoorAnswer>();
    read.mockReturnValue(wait.answer);
    join.mockResolvedValueOnce(changedTo("0.5"));
    await page.does(() => page.now().tap());
    expect(page.now().state).toMatchObject({ busy: true, problem: null });
    await page.does(() => page.now().tap());
    expect(versions()).toEqual(["0.4"]);
    await page.does(() => wait.come(cardOf("0.5")));
    expect(page.now().state).toMatchObject({ busy: false, problem: MESSAGES["join.stale"] });
    expect(page.now().view).toMatchObject({ card: { card: cardOf("0.5").card } });
    await page.does(() => page.now().tap());
    expect(join.mock.lastCall?.[0]).toMatchObject({ cardVersion: "0.5", nameNotice: "everyone" });
    expect(join).toHaveBeenCalledTimes(2);
    await page.leaves();
  });

  it("is never said yes to before it was read whole: a join that finds no connection then is tried again", async () => {
    const page = await runHook(() => useDoor(door));
    read.mockResolvedValueOnce({ kind: "network" }).mockResolvedValue(cardOf("0.5"));
    join.mockResolvedValueOnce(changedTo("0.5")).mockResolvedValueOnce(changedTo("0.5"));
    await page.does(() => page.now().tap());
    expect(page.now().state).toMatchObject({ busy: false, problem: MESSAGES["join.network"] });
    expect(page.now().view).toMatchObject({ card: { card: cardOf("0.4").card } });
    await page.does(() => page.now().tap());
    expect(page.now().state).toMatchObject({ busy: false, problem: MESSAGES["join.stale"] });
    await page.does(() => page.now().tap());
    expect(versions()).toEqual(["0.4", "0.4", "0.5"]);
    await page.leaves();
  });
});

describe("too many tries", () => {
  it("ask again once for any number of taps, and the button shows it", async () => {
    read.mockResolvedValue({ kind: "throttled", seconds: 0 } as DoorAnswer);
    const page = await runHook(() => useDoor(door));
    expect(page.now().view).toMatchObject({ kind: "stop", stop: "throttled" });
    const wait = later<DoorAnswer>();
    read.mockReturnValue(wait.answer);
    await page.does(() => page.now().readByTap());
    await page.does(() => page.now().readByTap());
    expect(page.now().reading).toBe(true);
    expect(read).toHaveBeenCalledTimes(2);
    await page.does(() => wait.come(cardOf("0.4")));
    expect(page.now().reading).toBe(false);
    expect(page.now().view).toMatchObject({ kind: "card", stage: "outside" });
    await page.leaves();
  });
});
