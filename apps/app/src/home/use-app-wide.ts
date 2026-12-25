import { usePlayer } from "#src/auth/player.tsx";
import { usePlatform } from "#src/home/use-home-config.ts";
import type { Part } from "#src/questify/together.ts";
import { useRead } from "#src/questify/use-read.ts";

/**
 * What belongs to the whole app and is shown here as well: the player's profile, with the level and whether today was
 * played, and what Questify says to everybody. It is read again with the rest of the page.
 */
export function useAppWide(): Part<unknown> {
  const { state, reload } = usePlayer();
  const { again } = usePlatform();
  const signedIn = state.status === "signed_in";
  // When the app starts, the profile is on its way already.
  const comes = signedIn && state.waiting === true;
  const read = useRead(async () => {
    await Promise.all([signedIn && !comes ? reload() : null, again()]);
    return true;
  }, [signedIn]);
  const lacks = signedIn && state.me === undefined;
  return { read: { ...read, failed: lacks && !comes }, value: lacks ? null : true };
}
