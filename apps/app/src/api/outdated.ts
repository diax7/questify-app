import type { ApiResult } from "#src/api/client.ts";

/** What the server says when it refuses this build: the lowest version it still takes, and where to get it. */
export type Outdated = Readonly<{
  minimumVersion: string;
  stores: Readonly<{ ios: string | null; android: string | null }>;
}>;

/** Only the two stores are ever opened, whatever the answer holds. */
const STORES = {
  ios: /^https:\/\/apps\.apple\.com\/\S+$/u,
  android: /^https:\/\/play\.google\.com\/\S+$/u,
} as const;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

function storeOf(stores: unknown, name: keyof typeof STORES): string | null {
  const link = isRecord(stores) ? stores[name] : undefined;
  return typeof link === "string" && STORES[name].test(link) ? link : null;
}

/**
 * The refusal of the whole build in an answer (FR-1735). A mini-game that is newer than this build answers with the same
 * status and code but names no version: that one is the game's own business (`event/games.ts`) and never locks the app.
 */
export function outdatedOf(answer: ApiResult): Outdated | null {
  if (answer.kind !== "error" || answer.status !== 426 || answer.code !== "update_required") {
    return null;
  }
  const { minimumVersion, stores } = answer.details;
  return typeof minimumVersion === "string"
    ? {
        minimumVersion,
        stores: { ios: storeOf(stores, "ios"), android: storeOf(stores, "android") },
      }
    : null;
}

/** An answer only an accepted build gets. The app's own regular reads often come back as "not changed". */
const accepted = (answer: ApiResult): boolean =>
  answer.kind === "ok" || (answer.kind === "error" && answer.status === 304);

/** Whether the server still takes this build, told by the calls the app makes anyway, like `reach.ts`. */
export function createOutdated() {
  let refusal: Outdated | null = null;
  const listeners = new Set<() => void>();
  const become = (next: Outdated | null): void => {
    if (next?.minimumVersion === refusal?.minimumVersion) return;
    refusal = next;
    for (const listener of listeners) listener();
  };
  return {
    report(answer: ApiResult): void {
      const next = outdatedOf(answer);
      if (next !== null || accepted(answer)) become(next);
    },
    current: (): Outdated | null => refusal,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export const outdated = createOutdated();
