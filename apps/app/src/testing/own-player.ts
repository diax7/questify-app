import {
  EMPTY_EQUIPMENT,
  checkUsername,
  type Equipment,
  type ProfileItem,
  type ProfilePatch,
} from "@questify/shared";
import { useSyncExternalStore } from "react";
import { vi } from "vitest";
import type { AuthedResult, Session } from "#src/api/session.ts";
import { createPlayerLoader, type Me, type PlayerState } from "#src/auth/player-state.ts";
import type { AlertButton } from "#src/platform/alert.ts";
import { answered } from "#src/testing/answers.ts";

/**
 * A player who is signed in, read by the app's own loader, and a server that keeps what they save. Import this file before
 * the hooks under test, and run them with `runHook`. The app's questions are heard by `alerts`.
 */
const LOST: AuthedResult = { kind: "network" };

/** One thing to wear, called by its own id. */
export const aThing = (id: string, kind: ProfileItem["kind"] = "frame"): ProfileItem => ({
  id,
  kind,
  name: { ar: id, en: id },
  visualKey: id,
});

const FRESH = {
  /** Who is signed in. */
  id: "own",
  username: "sara",
  avatar: "falcon",
  equipment: EMPTY_EQUIPMENT as Equipment,
  /** Whether the name may be changed now. */
  open: true,
  /** All there is to wear. */
  things: [] as readonly ProfileItem[],
  /** A change: "lost" is saved and its answer never comes, "deaf" does not even arrive; or what the server says to it. */
  saves: "heard" as "heard" | "lost" | "deaf" | AuthedResult,
  /** Whether the profile can be read. */
  reads: true,
  signedIn: true,
  /** An answer comes once this is over. */
  after: Promise.resolve() as Promise<unknown>,
  asked: [] as readonly string[],
};

/** The server: what it knows of the player, and how it hears what the phone asks. */
export const server = { ...FRESH };

const profile = () => ({
  id: server.id,
  username: server.username,
  avatar: server.avatar,
  equipment: server.equipment,
  usernameChange: { allowed: server.open, nextChangeAt: null },
  legal: { toAccept: [], guidelinesAccepted: true },
  identifiers: { phone: null, email: null },
});

/** A new name is written in the server's own way, and the next one has to wait. */
function rename(typed: string): void {
  const name = checkUsername(typed);
  if (name.ok) Object.assign(server, { username: name.username, open: false });
}

/** The thing with this id; what was worn there before when the change says nothing of its place. */
const put = (id: string | null | undefined, worn: ProfileItem | null): ProfileItem | null =>
  id === undefined ? worn : (server.things.find((one) => one.id === id) ?? null);

/** Keeps a change as the server does: a starter portrait takes the earned character off. */
function keep({ username, avatar, characterId, frameId, titleId }: ProfilePatch): void {
  const { character, frame, title } = server.equipment;
  if (username !== undefined) rename(username);
  if (avatar !== undefined) server.avatar = avatar;
  server.equipment = {
    character: avatar === undefined ? put(characterId, character) : null,
    frame: put(frameId, frame),
    title: put(titleId, title),
  };
}

const change = (patch: ProfilePatch): AuthedResult => {
  const { saves } = server;
  if (typeof saves === "object") return saves;
  if (saves !== "deaf") keep(patch);
  return saves === "heard" ? answered(profile()) : LOST;
};

const session: Pick<Session, "signedIn" | "request" | "signOut" | "onEnded" | "onLegalHold"> = {
  signedIn: async () => server.signedIn,
  signOut: async () => true,
  onEnded: () => () => undefined,
  onLegalHold: () => () => undefined,
  request: async ({ method, path, body }) => {
    server.asked = [...server.asked, `${method} ${path}`];
    const answer =
      method === "PATCH" ? change(body as ProfilePatch) : server.reads ? answered(profile()) : LOST;
    await server.after;
    return answer;
  },
};

const screen: { state: PlayerState } = { state: { status: "loading" } };
const watchers = new Set<() => void>();
const show = (state: PlayerState) => {
  screen.state = state;
  for (const watcher of watchers) watcher();
};
const watch = (watcher: () => void) => {
  watchers.add(watcher);
  return () => void watchers.delete(watcher);
};
const nothing = async () => undefined;
const loader = createPlayerLoader(session, show, { clear: nothing, claim: nothing });
loader.watch();

const usePlayer = () => ({ ...loader, state: useSyncExternalStore(watch, () => screen.state) });

/** The player as the screens have them; they are signed in as soon as `arrives` is over. */
export const player = {
  use: (): Me => {
    const { state } = usePlayer();
    if (state.status !== "signed_in" || state.me === undefined) throw new Error("no player");
    return state.me;
  },
  /** A fresh server with these things on it, and the player's first look at the app. */
  arrives: async (over: Partial<typeof server> = {}): Promise<void> => {
    Object.assign(server, FRESH, over);
    alerts.mockClear();
    await loader.arrive();
    server.asked = [];
  },
  /** The profile is read again, as after a sync. */
  reads: () => loader.reload(),
  /** The connection is back. */
  comesBack: () => loader.comeBack(),
};

/** Every question of the app's own, with its buttons. */
export const alerts =
  vi.fn<(title: string, message?: string, buttons?: readonly AlertButton[]) => void>();

/** Presses this button of the question that was asked last. */
export function answers(label: string): void {
  const button = alerts.mock.lastCall?.[2]?.find(({ text }) => text === label);
  if (button === undefined) throw new Error(`no button "${label}"`);
  button.onPress?.();
}

vi.mock("#src/api/app-session.ts", () => ({ api: { session }, keyValueStore: {} }));
vi.mock("#src/auth/player.tsx", () => ({ usePlayer }));
vi.mock("#src/platform/alert.ts", () => ({ showAlert: alerts }));
vi.mock("#src/i18n/provider.tsx", () => ({
  useI18n: () => ({ language: "en", rtl: false, t: (key: string) => key }),
}));
