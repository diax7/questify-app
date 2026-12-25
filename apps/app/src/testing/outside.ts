import { useSyncExternalStore } from "react";
import { vi } from "vitest";
import type { AuthedResult } from "#src/api/session.ts";
import type { Me, PlayerState } from "#src/auth/player-state.ts";
export { screen } from "#src/testing/screen.ts";

/**
 * The pages outside an event around a hook under test, down to the calls they send, on the screen of `screen.ts`. Import
 * this file before the hook. `server.says` holds the answer at each address, `player` who holds the phone.
 */
type Asked = Readonly<{ method: string; path: string; body?: unknown }>;
type Says = AuthedResult | ((asked: Asked) => AuthedResult | Promise<AuthedResult>);
export const NOBODY_ANSWERS: AuthedResult = { kind: "network" };

export const server = {
  says: {} as Record<string, Says>,
  asked: [] as Asked[],
  /** How often this address was asked. */
  times: (path: string) => server.asked.filter((one) => one.path === path).length,
};

async function request(asked: Asked): Promise<AuthedResult> {
  server.asked.push(asked);
  const says = server.says[asked.path] ?? NOBODY_ANSWERS;
  return typeof says === "function" ? says(asked) : says;
}

const held = { state: { status: "loading" } as PlayerState };
const watchers = new Set<() => void>();
const watch = (watcher: () => void) => {
  watchers.add(watcher);
  return () => void watchers.delete(watcher);
};

export const player = {
  is: (state: PlayerState): void => {
    held.state = state;
    for (const watcher of watchers) watcher();
  },
  /** Signed in, with this much of the profile. */
  has: (me: Partial<Me> = {}): void =>
    player.is({ status: "signed_in", me: { id: "me", username: "sara", ...me } as Me }),
  reload: vi.fn(async () => undefined),
};

export const sync = { syncNow: vi.fn(), celebrate: vi.fn() };

/** What the phone keeps. */
export const kept = new Map<string, string>();

/** Another phone: nobody is signed in, and nothing was asked, kept or shown yet. */
export function newPhone(): void {
  server.says = {};
  server.asked.length = 0;
  kept.clear();
  for (const heard of [player.reload, sync.syncNow, sync.celebrate]) heard.mockReset();
  held.state = { status: "signed_out", ended: false };
}

// Both load React Native, which only a bundler can read.
vi.mock("expo", () => ({}));
vi.mock("expo-localization", () => ({ getLocales: () => [] }));
vi.mock("#src/api/app-session.ts", () => ({
  api: { session: { request }, client: { request } },
  keyValueStore: {
    getItem: async (name: string) => kept.get(name) ?? null,
    setItem: async (name: string, value: string) => void kept.set(name, value),
    removeItem: async (name: string) => void kept.delete(name),
  },
}));
vi.mock("#src/auth/player.tsx", () => ({
  usePlayer: () => ({
    state: useSyncExternalStore(watch, () => held.state),
    reload: player.reload,
  }),
}));
vi.mock("#src/questify/QuestifySyncProvider.tsx", () => ({
  useQuestifySync: () => ({ version: 0, ...sync }),
}));
