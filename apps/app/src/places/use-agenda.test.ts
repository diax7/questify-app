import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MemberSession } from "@questify/shared";
import type { AuthedResult, Session } from "#src/api/session.ts";
import { answered, refused } from "#src/testing/answers.ts";
import { router } from "#src/testing/screen.ts";
import { runHook } from "#src/testing/run-hook.ts";
import { aSession } from "#src/testing/sessions.ts";

type Asked = Parameters<Session["request"]>[0];

/** The server: what it answers next, and the key each thing was asked with. */
const world = vi.hoisted(() => ({ says: [] as unknown[], keys: [] as string[] }));
vi.mock("#src/api/app-session.ts", () => ({
  api: {
    session: {
      request: async ({ path, headers }: Asked) => {
        world.keys.push(`${path.split("/").at(-1)} ${headers?.["idempotency-key"]}`);
        return world.says.shift();
      },
    },
  },
  keyValueStore: { getItem: async () => null },
}));
vi.mock("#src/i18n/provider.tsx", () => ({
  useI18n: () => ({ language: "en", t: (key: string) => key }),
}));
vi.mock("#src/platform/sound.ts", () => ({ sounds: { cue: () => undefined } }));

const { useNamed, useSeat } = await import("#src/places/use-agenda.ts");

const LOST: AuthedResult = { kind: "network" };
const TAKEN = answered({ outcome: "registered", replayed: false });
const talk = aSession("2026-11-01T10:00:00.000Z");
const seated: MemberSession = { ...talk, registered: true, cancellable: true };

/** The page with one session on it; `shows` is the next read of the agenda. */
async function page() {
  let read: readonly MemberSession[] = [talk];
  const reload = vi.fn();
  const seat = await runHook(() => useSeat("fair", read, reload));
  return {
    seat,
    reload,
    shows: async (session: MemberSession) => {
      read = [session];
      await seat.draws();
    },
    register: () => seat.does(() => seat.now().register(talk.id)),
    cancel: async () => {
      await seat.does(() => seat.now().askCancel(talk.id));
      await seat.does(() => seat.now().yes());
    },
  };
}
const holds = (seat: Readonly<{ now: () => ReturnType<typeof useSeat> }>) =>
  seat.now().sessions[0]?.registered;

beforeEach(() => {
  world.says = [];
  world.keys = [];
});
afterEach(() => vi.clearAllMocks());

describe("taking a seat", () => {
  it("shows the seat at once and reads the agenda again", async () => {
    world.says = [TAKEN];
    const { seat, register, reload } = await page();
    await register();
    expect(holds(seat)).toBe(true);
    expect(seat.now().problem).toBeNull();
    expect(reload).toHaveBeenCalledOnce();
  });

  it("says why a seat was refused, beside that session", async () => {
    world.says = [refused(409, "session_full", {}, { ar: "اكتملت المقاعد", en: "It is full" })];
    const { seat, register } = await page();
    await register();
    expect(holds(seat)).toBe(false);
    expect(seat.now().problem).toMatchObject({ id: talk.id });
  });

  it("leads Home when the sign-in has ended", async () => {
    world.says = [{ kind: "signed_out" }];
    const { register } = await page();
    await register();
    expect(router.replace).toHaveBeenCalledWith("/home");
  });

  it("asks once more with the same key after a lost line, so that it stays one seat", async () => {
    world.says = [LOST, TAKEN];
    const { seat, register, shows } = await page();
    await register();
    await shows({ ...talk });
    expect(seat.now().problem).not.toBeNull();
    await register();
    expect(world.keys).toHaveLength(2);
    expect(world.keys[0]).toBe(world.keys[1]);
  });

  it("takes its word back once the agenda shows that the lost one had worked", async () => {
    world.says = [LOST];
    const { seat, register, shows } = await page();
    await register();
    expect(seat.now().problem).not.toBeNull();
    await shows(seated);
    expect(seat.now().problem).toBeNull();
  });

  it("takes a new seat after one that was given back, and does not hear the old answer again", async () => {
    world.says = [LOST, answered({}), TAKEN];
    const { seat, register, cancel, shows } = await page();
    await register();
    await shows(seated);
    await cancel();
    expect(holds(seat)).toBe(false);
    await shows({ ...talk });
    await register();
    const [first, , last] = world.keys;
    expect(last).toMatch(/^register /);
    expect(last).not.toBe(first);
  });
});

/** The page with this in its address; the address is empty again once it has been heard. */
async function link(first: string | undefined, sessions: readonly MemberSession[]) {
  const address = { asked: first, sessions };
  const clear = vi.fn(() => {
    address.asked = undefined;
  });
  const agenda = await runHook(() => useNamed(address.asked, address.sessions, clear));
  return { agenda, clear, address };
}

describe("the session a notice names", () => {
  it("is told once, and again when it is named again", async () => {
    const { agenda, clear, address } = await link(talk.id, [talk]);
    const told = agenda.now();
    expect(told).toEqual({ id: talk.id });
    expect(clear).toHaveBeenCalledOnce();
    await agenda.draws();
    expect(agenda.now()).toBe(told);
    address.asked = talk.id;
    await agenda.draws();
    expect(agenda.now()).toEqual(told);
    expect(agenda.now()).not.toBe(told);
  });

  it("names nothing when that session is gone", async () => {
    const { agenda, clear } = await link("gone", [talk]);
    expect(agenda.now()).toBeNull();
    expect(clear).not.toHaveBeenCalled();
  });
});
