import type { CardLayout } from "@questify/shared";
import { useState } from "react";

/**
 * How the shelves look: as the organizer wants it, also when the event's settings come after its shop, until the player
 * takes the other look.
 */
export function useLook(wanted: CardLayout) {
  const [taken, take] = useState<CardLayout>();
  return [taken ?? wanted, take] as const;
}
