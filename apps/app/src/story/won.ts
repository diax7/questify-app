import type { MyRedemption } from "#src/event/shop-api.ts";

/** What a place in the ranking has won. */
export type Won = Pick<MyRedemption, "kind" | "name">;

/** It waits at the desk, or the player has it. */
const THEIRS: readonly string[] = ["reserved", "delivered", "handed_over"];

/** The prize a player's place has won, or null. One that was never collected in time is not brought up again. */
export const wonWithPlace = (
  prizes: readonly Pick<MyRedemption, "kind" | "name" | "source" | "status">[],
): Won | null =>
  prizes.find(({ source, status }) => source === "rank" && THEIRS.includes(status)) ?? null;
