import { vi } from "vitest";
import type { AuthedResult, Session } from "#src/api/session.ts";
import { createKeys } from "#src/operator/keys.ts";
import type { DoorSession } from "#src/operator/session-door.ts";
import type { ScannedPlayer } from "#src/operator/station.ts";
import { answered } from "#src/testing/answers.ts";
import { router } from "#src/testing/screen.ts";

/**
 * Operator mode around a hook under test, down to the calls it sends, on the screen of `screen.ts`. Import this file
 * before the hook. The words are their keys, nothing is drawn, heard or felt, and `server` answers what `says` tells it to.
 */
type Asked = Parameters<Session["request"]>[0];
type Says = (asked: Asked) => AuthedResult | Promise<AuthedResult>;

export const server = {
  asked: [] as Asked[],
  says: (() => answered({})) as Says,
  /** Everything sent to this address, oldest first. */
  sent: (path: RegExp) => server.asked.filter((one) => path.test(one.path)),
};
export const NOBODY_ANSWERS: AuthedResult = { kind: "network" };

/** The key each of these calls was sent under. */
export const keysOf = (calls: readonly Asked[]) =>
  calls.map(({ headers }) => headers?.["idempotency-key"]);

/** What the phone keeps. */
export const kept = new Map<string, string>();

export const mode = {
  removed: vi.fn<() => void>(),
  keys: createKeys(),
  practice: false,
  met: vi.fn<(player: ScannedPlayer) => void>(),
  stations: { counted: vi.fn<(questId: string) => void>(), refresh: vi.fn<() => void>() },
  doors: { current: [] as readonly DoorSession[] },
};

/** A new evening: nothing asked yet, nothing kept, nobody sent anywhere. */
export function newEvening(): void {
  server.asked.length = 0;
  server.says = () => answered({});
  kept.clear();
  mode.removed.mockReset();
  mode.keys = createKeys();
  mode.practice = false;
  mode.doors.current = [];
  const { counted, refresh } = mode.stations;
  for (const heard of [mode.met, counted, refresh, router.replace, router.back]) heard.mockReset();
}

vi.mock("#src/api/app-session.ts", () => ({
  api: {
    session: {
      request: async (asked: Asked) => {
        server.asked.push(asked);
        return server.says(asked);
      },
    },
  },
  keyValueStore: {
    getItem: async (name: string) => kept.get(name) ?? null,
    setItem: async (name: string, value: string) => void kept.set(name, value),
    removeItem: async (name: string) => void kept.delete(name),
  },
}));
vi.mock("#src/i18n/provider.tsx", () => ({
  useI18n: () => ({
    language: "en",
    t: (key: string, params?: Readonly<Record<string, string>>) =>
      params === undefined ? key : `${key} ${JSON.stringify(params)}`,
  }),
}));
vi.mock("#src/operator/OperatorContext.tsx", () => ({
  useOperator: () => ({ eventId: "event", ...mode }),
}));
vi.mock("#src/operator/ResultCover.tsx", () => ({ ResultCover: () => null }));
vi.mock("#src/operator/feel.ts", () => ({ feel: vi.fn() }));
vi.mock("#src/components/Loaded.tsx", () => ({ Loaded: () => null }));
vi.mock("#src/components/StateView.tsx", () => ({ StateView: () => null }));
