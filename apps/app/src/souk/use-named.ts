import { router, useIsFocused, useLocalSearchParams } from "expo-router";
import { useEffect } from "react";
import type { ShopView } from "#src/event/shop-api.ts";
import type { ShopActions, Step } from "#src/event/use-shop.ts";

/** What the address of the shop can name, as its parameters are called: a ticket of the player's, or a prize. */
type Named = Readonly<Record<"redemption" | "reward", string | undefined>>;

const clearLink = () => router.setParams({ redemption: undefined, reward: undefined });

/**
 * What the shop opens for an address, once it has it: the ticket a notice is about, also one that is over, which says what
 * became of it, or a prize. In a closed shop no prize stands anywhere.
 */
function stepTo(named: Named, { shop, redemptions, rewards }: ShopView): Step | undefined {
  const mine = redemptions.find(({ id }) => id === named.redemption);
  if (mine !== undefined) return { stage: "ticket", id: mine.id };
  const prize = shop.state === "closed" ? undefined : rewards.find(({ id }) => id === named.reward);
  return prize && { stage: "offer", reward: prize, named: true };
}

/**
 * Opens what the address names, once for each time: a notice names a ticket (`?redemption=`), a sponsor's page a prize
 * (`?reward=`). Then the address names it no longer, so the same way opens it again.
 */
export function useNamed(
  view: ShopView | undefined,
  { open, pending }: Pick<ShopActions, "open" | "pending">,
): void {
  const { redemption, reward } = useLocalSearchParams<{ redemption?: string; reward?: string }>();
  // The address can only be changed for the page in front, and nothing opens while a call is on its way.
  const ready = useIsFocused() && pending === null;
  useEffect(() => {
    if (view === undefined || !ready) return;
    const step = stepTo({ redemption, reward }, view);
    if (step === undefined) return;
    open(step);
    clearLink();
  }, [view, ready, redemption, reward, open]);
}
