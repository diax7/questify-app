import type { PendingResult } from "#src/event/games.ts";
import type { KeyValueStore } from "#src/event/launch.ts";

/** The results of finished rounds that wait on this phone for the server (ADR-881). They are one player's alone. */
export const ROUNDS_KEY = "questify.rounds";

const TEXTS = ["eventId", "questId", "roundId", "key", "deadlineAt"] as const;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/** Whether this is a result as it was written: what an older app or a broken write left behind is not sent. */
const isResult = (value: unknown): value is PendingResult =>
  isRecord(value) &&
  TEXTS.every((name) => typeof value[name] === "string") &&
  typeof value["offsetMs"] === "number" &&
  Array.isArray(value["inputs"]) &&
  "claimed" in value;

/** Where results wait while the app is closed. A phone that keeps nothing only loses that. */
export const keptRounds = (store: KeyValueStore) => ({
  read: async (): Promise<readonly PendingResult[]> => {
    try {
      const kept: unknown = JSON.parse((await store.getItem(ROUNDS_KEY)) ?? "[]");
      return Array.isArray(kept) ? kept.filter(isResult) : [];
    } catch {
      return [];
    }
  },
  write: (results: readonly PendingResult[]): void =>
    void store.setItem(ROUNDS_KEY, JSON.stringify(results)).catch(() => undefined),
});
