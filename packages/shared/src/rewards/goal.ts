import { z } from "zod";
import type { ShopState } from "#src/rewards/shop-window";

/**
 * What keeps a player from reserving the goal on Home, whatever their points say, by the names the app's shop gives them:
 * the shop has not opened yet, the prize desk has closed for good, only the desk sells it, or it opens later (at
 * `opensAt`). That it is sold out or waits for a community goal stands in the goal's own fields.
 */
export const GOAL_SHUTS = ["shop_closed", "desk_finished", "at_desk", "not_yet"] as const;
export type GoalShut = (typeof GOAL_SHUTS)[number];

/**
 * The part of Home's goal that says so. An API from before sends neither field; a reason this version does not know keeps
 * the goal shut all the same.
 */
export const goalShutSchema = z.object({
  shut: z.string().nullable().optional(),
  opensAt: z.iso.datetime({ offset: true }).nullable().optional(),
});

/** A shop as it stands for one player: its state, and the two things that can close the prize desk to them. */
export type GoalShop = Readonly<{
  state: ShopState;
  /** The desk's last hours are over. */
  deskFinished: boolean;
  /** Prizes are reserved in the app (FR-1834); else the desk sells what it hands over. */
  reservation: boolean;
}>;

/**
 * What a reservation of this prize would be refused for now (`spend_checks`), as the app's shop says it of the same
 * prize; null for nothing. The server's Home and the phone in the organizer's preview both ask here.
 */
export function goalShutOf(
  prize: Readonly<{ kind: string; opensAt: Date | null }>,
  shop: GoalShop,
  now: Date,
): GoalShut | null {
  if (shop.state !== "open") return "shop_closed";
  if (prize.kind !== "digital" && shop.deskFinished) return "desk_finished";
  if (prize.kind !== "digital" && !shop.reservation) return "at_desk";
  return prize.opensAt !== null && prize.opensAt > now ? "not_yet" : null;
}
