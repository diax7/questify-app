import type { ProfileItem } from "@questify/shared";
import { usePlayer } from "#src/auth/player.tsx";
import { isWorn, wearing } from "#src/questify/dress.ts";
import { useSaveProfile } from "#src/questify/use-save-profile.ts";

type Things = readonly ProfileItem[];

/** Puts things on at once, from anywhere they are shown: the road, an achievement, a new level. */
export function useWear() {
  const { state } = usePlayer();
  const { busy, problem, save } = useSaveProfile();
  const equipment = state.status === "signed_in" ? state.me?.equipment : undefined;
  return {
    busy,
    problem,
    wear: (items: Things) => void save(wearing(items)),
    wears: (items: Things) => isWorn(equipment, items),
  };
}
