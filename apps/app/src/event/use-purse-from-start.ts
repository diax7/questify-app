import { usePathname } from "expo-router";
import { useEffect, useRef } from "react";
import { api, keyValueStore } from "#src/api/app-session.ts";
import { usePlayer } from "#src/auth/player.tsx";
import { keptHome } from "#src/event/kept-homes.ts";
import { firstPurse, pursedBy } from "#src/event/purse-read.ts";
import { recallBalance } from "#src/event/purse.ts";

/**
 * The purse of a visit that begins anywhere but on Home: at a link to a quest, from a push, or where a browser loaded its
 * page again. Home tells its own; here the kept number stands until the server has said the one that counts now.
 */
export function usePurseFromStart(eventId: string): void {
  const elsewhere = useRef(usePathname() !== `/event/${eventId}`).current;
  const signedIn = usePlayer().state.status === "signed_in";
  useEffect(() => {
    if (!elsewhere || !signedIn) return;
    void keptHome(keyValueStore, eventId).then((home) => {
      if (home !== undefined) pursedBy(home, eventId, recallBalance);
    });
    firstPurse(api.session, eventId);
  }, [elsewhere, signedIn, eventId]);
}
