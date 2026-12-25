import { AVATAR_ART, TAB_ART } from "#src/art/meaning.ts";
import type { ArtName } from "#src/art/registry.ts";
import type { PlayerState } from "#src/auth/player-state.ts";
import { faceOf } from "#src/components/avatar-look.ts";
import type { Destination } from "#src/components/Dock.tsx";

/** The hat a traveller starts with, for somebody without a character of their own. */
const HAT = AVATAR_ART["explorer-hat"];

/** The picture on Profile is the player's own character. Null while it is on its way: a guess would turn into another. */
function profileArt(state: PlayerState): ArtName | null {
  if (state.status === "loading") return null;
  if (state.status === "signed_out") return HAT;
  if (state.me === undefined) return state.waiting === true ? null : HAT;
  return faceOf(state.me.avatar, state.me.equipment) ?? HAT;
}

/**
 * The bar outside events (FR-830, T-408b, T-404d): Home, Explore, Scan in the middle, Journey and Profile, in one
 * left-to-right order in both languages (ADR-110 note; Q-100). Each name is a route file of `app/(questify)`.
 */
export const questifyTabs = (player: PlayerState): readonly Destination[] => [
  { name: "home", title: "nav.home", icon: TAB_ART.camp },
  { name: "explore", title: "nav.explore", icon: TAB_ART.explore },
  { name: "scan", title: "nav.scan" },
  { name: "journey", title: "nav.journey", icon: TAB_ART.journey },
  { name: "profile", title: "nav.profile", icon: profileArt(player) },
];
